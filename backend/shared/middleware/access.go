package middleware

import (
	"net/http"

	"github.com/zippyra/backend/shared/ctxkeys"
	"github.com/zippyra/backend/shared/errors"
	"github.com/zippyra/backend/shared/jwt"
)

// RequireSystem only lets other Zippyra services through. Use it after
// AuthMiddleware.
func RequireSystem(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		claims, _ := r.Context().Value(ctxkeys.UserClaims).(*jwt.Claims)
		if claims == nil || claims.UserType != "SYSTEM" {
			errors.WriteError(w, http.StatusForbidden, errors.CodeForbidden, "Only for internal services", nil)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// RequireStoreAccess keeps customers out of store operations. Staff may only name
// their own store and chain in the query, chain users only their own chain. Use it
// after AuthMiddleware.
func RequireStoreAccess(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		claims, _ := r.Context().Value(ctxkeys.UserClaims).(*jwt.Claims)
		if claims == nil || !maySeeStore(claims, r.URL.Query().Get("store_id"), r.URL.Query().Get("chain_id")) {
			errors.WriteError(w, http.StatusForbidden, errors.CodeForbidden, "You have no access to this store", nil)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func maySeeStore(claims *jwt.Claims, storeID, chainID string) bool {
	ownChain := chainID == "" || chainID == claims.ChainID
	switch claims.UserType {
	case "SYSTEM", "ADMIN":
		return true
	case "CHAIN_HQ":
		return ownChain
	case "STAFF":
		return ownChain && (storeID == "" || storeID == claims.StoreID)
	}
	return false
}
