package main

import (
	"net/http"
	"strings"

	"github.com/zippyra/backend/shared/health"
	"github.com/zippyra/backend/shared/middleware"
)

func SetupRoutes(handler *AuditHandler) http.Handler {
	root := http.NewServeMux()
	root.HandleFunc("/healthz/live", health.LiveHandler)
	root.HandleFunc("/healthz/ready", health.ReadyHandler)
	root.HandleFunc("/healthz/startup", health.StartupHandler)

	// Everything else is for administrators.
	mux := http.NewServeMux()
	root.Handle("/v1/audit/", middleware.RequireAdmin(handler.jwtSecret)(mux))

	mux.HandleFunc("/v1/audit/actions", handler.HandleListActions)

	// Kafka DLQ Routes
	mux.HandleFunc("/v1/audit/kafka/dlq-topics", handler.HandleListDLQTopics)
	mux.HandleFunc("/v1/audit/kafka/dlq-topics/", func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/replay") {
			handler.HandleReplayDLQMessages(w, r)
		} else if strings.HasSuffix(r.URL.Path, "/messages") {
			if r.Method == http.MethodDelete {
				handler.HandleDiscardDLQMessages(w, r)
			} else {
				handler.HandlePeekDLQMessages(w, r)
			}
		} else {
			handler.HandlePeekDLQMessages(w, r)
		}
	})

	// Feature Flag Admin Routes
	mux.HandleFunc("/v1/audit/feature-flags", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPost {
			handler.HandleCreateFeatureFlag(w, r)
		} else {
			handler.HandleListFeatureFlags(w, r)
		}
	})
	mux.HandleFunc("/v1/audit/feature-flags/", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPut {
			handler.HandleUpdateFeatureFlag(w, r)
		} else if r.Method == http.MethodDelete {
			handler.HandleDeleteFeatureFlag(w, r)
		} else {
			handler.HandleListFeatureFlags(w, r)
		}
	})

	h := middleware.MaxBytesMiddleware(1048576)(root)
	h = middleware.CORSMiddleware(h)
	h = middleware.RecoverMiddleware(h)

	return h
}
