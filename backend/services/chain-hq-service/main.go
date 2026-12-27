package main

import (
	"log"
	"net/http"
	"os"
	"time"

	"github.com/zippyra/backend/shared/audit"
	"github.com/zippyra/backend/shared/db"
	"github.com/zippyra/backend/shared/jwt"
	"github.com/zippyra/backend/shared/logger"
	"github.com/zippyra/backend/shared/phoneotp"
	"github.com/zippyra/backend/shared/runenv"
)

func main() {
	logger.Info("Starting chain-hq-service...")

	if err := jwt.CheckSecret(os.Getenv("JWT_SECRET")); err != nil {
		log.Fatal(err)
	}

	var repo Repository
	database, err := db.ConnectDB(os.Getenv("DATABASE_URL"))
	if err != nil || database == nil {
		if !runenv.IsLocal() {
			log.Fatalf("Database unavailable: %v", err)
		}
		logger.Warn("Database unavailable, using MemoryRepository fallback")
		repo = NewMemoryRepository()
	} else {
		defer database.Close()
		repo = NewPostgresRepository(database)
	}

	auditPub := audit.NewPublisher(nil, "chain-hq-service")

	otp, err := phoneotp.NewFromEnv("chain_hq")
	if err != nil {
		log.Fatal(err)
	}

	authH := NewAuthHandler(repo, otp)
	userH := NewUserManagementHandler(repo, auditPub)
	dashH := NewDashboardHandler()
	bulkH := NewBulkImportHandler(repo, auditPub)

	router := SetupRoutes(authH, userH, dashH, bulkH)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8096"
	}

	logger.Info("chain-hq-service listening on :%s", port)
	if err := (&http.Server{Addr: ":" + port, Handler: router, ReadHeaderTimeout: 10 * time.Second}).ListenAndServe(); err != nil {
		log.Fatalf("Server failed: %v", err)
	}
}
