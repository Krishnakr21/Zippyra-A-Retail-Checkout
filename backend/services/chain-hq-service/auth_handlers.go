package main

import (
	"encoding/json"
	stderrors "errors"
	"net"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/zippyra/backend/shared/ctxkeys"
	"github.com/zippyra/backend/shared/errors"
	"github.com/zippyra/backend/shared/jwt"
	"github.com/zippyra/backend/shared/logger"
	"github.com/zippyra/backend/shared/phoneotp"
	"github.com/zippyra/backend/shared/validator"
)

type AuthHandler struct {
	repo      Repository
	otp       *phoneotp.Service
	jwtSecret string
}

func NewAuthHandler(repo Repository, otp *phoneotp.Service) *AuthHandler {
	secret := os.Getenv("JWT_SECRET")
	if secret == "" {
		secret = "zippyra-dev-jwt-secret-key-32bytes"
	}
	return &AuthHandler{
		repo:      repo,
		otp:       otp,
		jwtSecret: secret,
	}
}

func (h *AuthHandler) getClaims(r *http.Request) *jwt.Claims {
	if val := r.Context().Value(ctxkeys.UserClaims); val != nil {
		if c, ok := val.(*jwt.Claims); ok {
			return c
		}
	}
	if val := r.Context().Value(ctxkeys.Claims); val != nil {
		if c, ok := val.(*jwt.Claims); ok {
			return c
		}
	}
	return nil
}

func clientIP(r *http.Request) string {
	if forwarded := r.Header.Get("X-Forwarded-For"); forwarded != "" {
		first, _, _ := strings.Cut(forwarded, ",")
		return strings.TrimSpace(first)
	}
	if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		return host
	}
	return r.RemoteAddr
}

func (h *AuthHandler) HandleSendOTP(w http.ResponseWriter, r *http.Request) {
	var req SendOTPRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || !validator.ValidatePhone(req.Phone) {
		errors.WriteError(w, http.StatusBadRequest, errors.CodeInvalidRequest, "Valid E.164 phone number required (+91...)", nil)
		return
	}

	user, err := h.repo.GetUserByPhone(r.Context(), req.Phone)
	if err != nil || !user.IsActive {
		// Deliberately uninformative 403 response matching retailer-auth-service
		errors.WriteError(w, http.StatusForbidden, CodeChainHQUserNotRegistered, "Phone number is not registered for Chain HQ access", nil)
		return
	}

	if err := h.otp.Send(r.Context(), user.Phone, clientIP(r)); err != nil {
		if stderrors.Is(err, phoneotp.ErrRateLimited) {
			errors.WriteError(w, http.StatusTooManyRequests, errors.CodeRateLimitExceeded, "Too many codes requested. Try again in 15 minutes.", nil)
			return
		}
		logger.Error("could not send login code to %s: %v", logger.MaskPhone(user.Phone), err)
		errors.WriteError(w, http.StatusInternalServerError, errors.CodeInternalError, "Failed to send OTP", nil)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{
		"status":  "otp_sent",
		"message": "OTP sent successfully",
	})
}

func (h *AuthHandler) HandleVerifyOTP(w http.ResponseWriter, r *http.Request) {
	var req VerifyOTPRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || !validator.ValidatePhone(req.Phone) || req.OTP == "" {
		errors.WriteError(w, http.StatusBadRequest, errors.CodeInvalidRequest, "Phone and OTP are required", nil)
		return
	}

	user, err := h.repo.GetUserByPhone(r.Context(), req.Phone)
	if err != nil || !user.IsActive {
		errors.WriteError(w, http.StatusForbidden, CodeChainHQUserNotRegistered, "Phone number is not registered for Chain HQ access", nil)
		return
	}

	switch err := h.otp.Verify(r.Context(), user.Phone, strings.TrimSpace(req.OTP)); {
	case err == nil:
	case stderrors.Is(err, phoneotp.ErrTooManyAttempts):
		errors.WriteError(w, http.StatusTooManyRequests, errors.CodeRateLimitExceeded, "Too many wrong codes. Request a new one.", nil)
		return
	case stderrors.Is(err, phoneotp.ErrInvalid):
		errors.WriteError(w, http.StatusBadRequest, errors.CodeOTPInvalid, "Invalid OTP code", nil)
		return
	case stderrors.Is(err, phoneotp.ErrExpired):
		errors.WriteError(w, http.StatusBadRequest, errors.CodeOTPExpired, "This code has expired. Request a new one.", nil)
		return
	default:
		logger.Error("could not check login code: %v", err)
		errors.WriteError(w, http.StatusInternalServerError, errors.CodeInternalError, "Failed to verify OTP", nil)
		return
	}

	sessionID := uuid.New().String()
	sess := &ChainHQSession{
		ID:            sessionID,
		ChainHQUserID: user.ID,
		DeviceID:      req.DeviceID,
		CreatedAt:     time.Now().UTC(),
	}
	_ = h.repo.CreateSession(r.Context(), sess)

	claims := &jwt.Claims{
		UserID:    user.ID,
		ChainID:   user.ChainID,
		Role:      user.Role,
		UserType:  "CHAIN_HQ",
		SessionID: sessionID,
	}

	// 8 hour access TTL, 30 days refresh TTL
	accessToken, err := jwt.GenerateToken(claims, h.jwtSecret, 8*time.Hour)
	if err != nil {
		errors.WriteError(w, http.StatusInternalServerError, errors.CodeInternalError, "Failed to issue token", nil)
		return
	}
	rawRefresh, _, _ := jwt.GenerateRefreshToken()

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"access_token":  accessToken,
		"refresh_token": rawRefresh,
		"user": map[string]interface{}{
			"id":       user.ID,
			"chain_id": user.ChainID,
			"phone":    logger.MaskPhone(user.Phone),
			"name":     user.Name,
			"role":     user.Role,
		},
	})
}

func (h *AuthHandler) HandleRefresh(w http.ResponseWriter, r *http.Request) {
	claims := h.getClaims(r)
	if claims == nil || claims.UserType != "CHAIN_HQ" {
		errors.WriteError(w, http.StatusUnauthorized, errors.CodeUnauthorized, "Valid CHAIN_HQ session required", nil)
		return
	}

	user, err := h.repo.GetUserByID(r.Context(), claims.UserID)
	if err != nil || !user.IsActive {
		errors.WriteError(w, http.StatusForbidden, CodeChainHQUserNotRegistered, "Account is not registered or is inactive", nil)
		return
	}

	newAccessToken, err := jwt.GenerateToken(claims, h.jwtSecret, 8*time.Hour)
	if err != nil {
		errors.WriteError(w, http.StatusInternalServerError, errors.CodeInternalError, "Failed to issue token", nil)
		return
	}
	rawRefresh, _, _ := jwt.GenerateRefreshToken()

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{
		"access_token":  newAccessToken,
		"refresh_token": rawRefresh,
	})
}

func (h *AuthHandler) HandleLogout(w http.ResponseWriter, r *http.Request) {
	claims := h.getClaims(r)
	if claims != nil && claims.UserID != "" {
		_ = h.repo.RevokeUserSessions(r.Context(), claims.UserID)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "logged_out"})
}

func (h *AuthHandler) HandleMe(w http.ResponseWriter, r *http.Request) {
	claims := h.getClaims(r)
	if claims == nil || claims.UserID == "" {
		errors.WriteError(w, http.StatusUnauthorized, errors.CodeUnauthorized, "Unauthorized", nil)
		return
	}

	user, err := h.repo.GetUserByID(r.Context(), claims.UserID)
	if err != nil {
		errors.WriteError(w, http.StatusNotFound, errors.CodeNotFound, "User not found", nil)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"id":        user.ID,
		"chain_id":  user.ChainID,
		"phone":     logger.MaskPhone(user.Phone),
		"name":      user.Name,
		"role":      user.Role,
		"is_active": user.IsActive,
	})
}
