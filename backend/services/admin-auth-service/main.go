package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/zippyra/backend/shared/audit"
	"github.com/zippyra/backend/shared/crypto"
	"github.com/zippyra/backend/shared/db"
	"github.com/zippyra/backend/shared/jwt"
	"github.com/zippyra/backend/shared/logger"
	"github.com/zippyra/backend/shared/runenv"
)

func main() {
	logger.Info("Starting admin-auth-service...")

	if err := jwt.CheckSecret(os.Getenv("JWT_SECRET")); err != nil {
		log.Fatal(err)
	}
	if _, err := crypto.GetEncryptionKey(""); err != nil {
		log.Fatal(err) // it protects the administrators' 2FA secrets
	}

	var repo Repository
	database, err := db.ConnectDB(os.Getenv("DATABASE_URL"))
	if err != nil || database == nil {
		// An empty in-memory store would let the first administrator enroll 2FA again.
		if !runenv.IsLocal() {
			log.Fatalf("Database unavailable: %v", err)
		}
		logger.Warn("Database unavailable, starting with MemoryRepository fallback")
		repo = NewMemoryRepository()
	} else {
		defer database.Close()
		repo = NewPostgresRepository(database)
	}

	if err := createFirstAdmin(context.Background(), repo, os.Getenv("BOOTSTRAP_ADMIN_EMAIL")); err != nil {
		log.Fatalf("Could not create the first administrator: %v", err)
	}

	googleVal := &RealGoogleTokenValidator{}
	auditPub := audit.NewPublisher(nil, "admin-auth-service")

	authHandler := NewAdminAuthHandler(repo, googleVal, auditPub)
	mgmtHandler := NewAdminManagementHandler(repo)

	router := SetupRoutes(authHandler, mgmtHandler)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8095"
	}

	logger.Info("admin-auth-service listening on :%s", port)
	if err := (&http.Server{Addr: ":" + port, Handler: router, ReadHeaderTimeout: 10 * time.Second}).ListenAndServe(); err != nil {
		log.Fatalf("Server failed: %v", err)
	}
}
