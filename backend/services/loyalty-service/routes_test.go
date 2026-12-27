package main

import (
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/mux"
	"github.com/zippyra/backend/shared/jwt"
)

func TestCustomersReachTheirPointsButNotTheInternalRoutes(t *testing.T) {
	const secret = "sec"
	db := setupTestDB(t)
	defer db.Close()
	repo := NewPostgresRepository(db)
	router := mux.NewRouter()
	RegisterRoutes(router, NewCustomerHandler(repo), NewInternalHandler(repo), db, secret)

	token, err := jwt.GenerateToken(&jwt.Claims{UserID: "customer-1", UserType: "CUSTOMER"}, secret, time.Minute)
	if err != nil {
		t.Fatal(err)
	}
	for path, want := range map[string]int{
		"GET /v1/loyalty/balance":           200,
		"GET /v1/loyalty/history":           200,
		"POST /v1/loyalty/internal/reserve": 403,
	} {
		method, url, _ := strings.Cut(path, " ")
		r := httptest.NewRequest(method, url, strings.NewReader("{}"))
		r.Header.Set("Authorization", "Bearer "+token)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, r)
		if w.Code != want {
			t.Errorf("%s: got %d, want %d: %s", path, w.Code, want, w.Body)
		}
	}
}
