package main

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/zippyra/backend/shared/logger"
)

// createFirstAdmin registers email as SUPER_ADMIN when there are no
// administrators yet. Everyone else is invited by an existing administrator, so
// without this nobody could ever sign in. It does nothing once an admin exists.
func createFirstAdmin(ctx context.Context, repo Repository, email string) error {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" {
		return nil
	}
	_, total, err := repo.ListAdmins(ctx, "", 1, 1)
	if err != nil {
		return fmt.Errorf("count administrators: %w", err)
	}
	if total > 0 {
		return nil
	}

	if domain := allowedAdminDomain(); !strings.HasSuffix(email, "@"+strings.ToLower(domain)) {
		return fmt.Errorf("BOOTSTRAP_ADMIN_EMAIL must end in @%s (see ALLOWED_ADMIN_EMAIL_DOMAIN)", domain)
	}
	name, _, _ := strings.Cut(email, "@")
	err = repo.CreateAdmin(ctx, &AdminUser{Email: email, Name: name, Role: RoleSuperAdmin, IsActive: true})
	if errors.Is(err, ErrAdminAlreadyExists) {
		return nil // another replica was faster
	}
	if err != nil {
		return err
	}
	logger.Info("Created the first administrator: %s", logger.MaskEmail(email))
	return nil
}
