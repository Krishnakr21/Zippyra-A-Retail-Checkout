package main

import (
	"fmt"
	"net/http"
	"strings"

	"github.com/zippyra/backend/shared/devauth"
	"github.com/zippyra/backend/shared/errors"
	"github.com/zippyra/backend/shared/jwt"
)

// UserClaims identifies the store manager or chain HQ user managing offers and coupons.
type UserClaims struct {
	UserID  string
	Role    string
	ChainID string // empty only in local development, where any chain is allowed
	StoreID string
}

func (c *UserClaims) isChainHQ() bool {
	switch c.Role {
	case "OWNER", "FINANCE", "OPERATIONS", "CHAIN_HQ":
		return true
	}
	return false
}

func (c *UserClaims) inChain(chainID string) bool {
	return c.ChainID == "" || c.ChainID == chainID
}

func (c *UserClaims) defaultChainID() string {
	if c.ChainID == "" {
		return "chain-default-001"
	}
	return c.ChainID
}

// canManage applies the offer rules to coupons: chain-wide needs an OWNER, and
// store staff may only touch their own store.
func (c *UserClaims) canManage(chainID string, storeID *string) bool {
	if !c.inChain(chainID) {
		return false
	}
	if storeID == nil || *storeID == "" {
		return c.Role == "OWNER"
	}
	return c.isChainHQ() || c.StoreID == *storeID
}

// adminClaimsFromRequest accepts tokens issued to store managers and chain HQ users.
func adminClaimsFromRequest(r *http.Request, jwtSecret string) (*UserClaims, error) {
	if token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer "); ok {
		claims, err := jwt.ParseAndVerifyToken(token, jwtSecret)
		if err == nil {
			user := &UserClaims{UserID: claims.UserID, Role: claims.Role, ChainID: claims.ChainID, StoreID: claims.StoreID}
			isManager := claims.UserType == "STAFF" && claims.Role == "MANAGER" && claims.StoreID != ""
			isHQ := claims.UserType == "CHAIN_HQ" && user.isChainHQ()
			if claims.ChainID == "" || (!isManager && !isHQ) {
				return nil, fmt.Errorf("token does not belong to a store manager or chain HQ user")
			}
			return user, nil
		}
	}

	if !devauth.Enabled() {
		return nil, fmt.Errorf("missing or invalid token")
	}
	user := &UserClaims{UserID: "usr-admin-001", Role: "MANAGER"}
	if claims := devauth.HeaderClaims(r); claims != nil {
		user.ChainID, user.StoreID = claims.ChainID, claims.StoreID
		if claims.UserID != "" {
			user.UserID = claims.UserID
		}
		if claims.Role != "" {
			user.Role = claims.Role
		}
	}
	return user, nil
}

func writeChainMismatch(w http.ResponseWriter) {
	errors.WriteError(w, http.StatusForbidden, "CHAIN_SCOPE_MISMATCH", "Not allowed for another chain", nil)
}

func writeCouponForbidden(w http.ResponseWriter) {
	errors.WriteError(w, http.StatusForbidden, errors.CodeForbidden, "Not allowed to manage this coupon", nil)
}
