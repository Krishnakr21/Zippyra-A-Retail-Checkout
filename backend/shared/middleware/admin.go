package middleware

import (
	"context"
	"net/http"
	"strings"

	"github.com/zippyra/backend/shared/ctxkeys"
	"github.com/zippyra/backend/shared/errors"
	"github.com/zippyra/backend/shared/jwt"
)

// RequireAdmin only lets tokens from admin-auth-service through. Every
// administrator may read; SUPPORT may not change anything.
func RequireAdmin(secret string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
			if !ok {
				errors.WriteError(w, http.StatusUnauthorized, errors.CodeUnauthorized, "Authorization token required", nil)
				return
			}
			claims, err := jwt.ParseAndVerifyToken(token, secret)
			if err != nil {
				errors.WriteError(w, http.StatusUnauthorized, errors.CodeUnauthorized, "Invalid or expired token", nil)
				return
			}

			readOnly := r.Method == http.MethodGet || r.Method == http.MethodHead
			isAdmin := claims.UserType == "ADMIN" && claims.AdminID != ""
			if !isAdmin || (!readOnly && !claims.IsPlatformAdmin()) {
				errors.WriteError(w, http.StatusForbidden, errors.CodeForbidden, "Administrator access required", nil)
				return
			}

			ctx := context.WithValue(r.Context(), ctxkeys.UserClaims, claims)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}
