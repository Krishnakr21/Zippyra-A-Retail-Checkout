package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gorilla/mux"
	"github.com/zippyra/backend/shared/db"
	"github.com/zippyra/backend/shared/jwt"
	"github.com/zippyra/backend/shared/logger"
	"github.com/zippyra/backend/shared/middleware"
	"github.com/zippyra/backend/shared/phoneotp"
	"github.com/zippyra/backend/shared/runenv"
)

func main() {
	jwtSecret := jwt.SecretFromEnv()
	if err := jwt.CheckSecret(jwtSecret); err != nil {
		log.Fatal(err)
	}

	var repo Repository
	healthy := func() bool { return true }
	dbConn, err := db.ConnectDB(os.Getenv("DATABASE_URL"))
	if err == nil {
		defer dbConn.Close()
		repo = NewPostgresRepository(dbConn)
		healthy = func() bool { return dbConn.PingContext(context.Background()) == nil }
	} else if runenv.IsLocal() {
		logger.Warn("Database unavailable, starting with MemoryRepository fallback")
		repo = NewMemoryRepository()
	} else {
		log.Fatalf("Database unavailable: %v", err)
	}

	codes, err := phoneotp.NewFromEnv("staff")
	if err != nil {
		log.Fatal(err)
	}
	otpSvc := NewOTPService(repo, codes)
	pinSvc := NewPINService(repo)
	shiftSvc := NewShiftService(repo)

	staffH := NewStaffHandler(repo, jwtSecret)
	authH := NewAuthHandler(repo, otpSvc, pinSvc, jwtSecret)
	shiftH := NewShiftHandler(shiftSvc, jwtSecret)

	router := mux.NewRouter()
	RegisterRoutes(router, staffH, authH, shiftH, healthy)

	handler := middleware.MaxBytesMiddleware(1048576)(router)
	handler = middleware.CORSMiddleware(handler)
	handler = middleware.RecoverMiddleware(handler)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8094"
	}

	srv := &http.Server{
		Addr:         ":" + port,
		Handler:      handler,
		ReadTimeout:  5 * time.Second,
		WriteTimeout: 10 * time.Second,
		IdleTimeout:  120 * time.Second,
	}

	go func() {
		logger.Info("Starting retailer-auth-service on port %s...", port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			logger.Error("Server failed: %v", err)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	<-stop

	logger.Info("Shutting down retailer-auth-service gracefully...")
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := srv.Shutdown(ctx); err != nil {
		logger.Error("Server forced to shutdown: %v", err)
	}
}
