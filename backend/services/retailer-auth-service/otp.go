package main

import (
	"context"
	"errors"

	"github.com/zippyra/backend/shared/phoneotp"
)

// OTPService signs store staff in with a code sent to their registered phone.
type OTPService struct {
	repo  Repository
	codes *phoneotp.Service
}

func NewOTPService(repo Repository, codes *phoneotp.Service) *OTPService {
	return &OTPService{repo: repo, codes: codes}
}

// activeStaff gives the same error for unknown and deactivated phones, so the
// caller cannot tell them apart.
func (s *OTPService) activeStaff(ctx context.Context, phone string) (*StaffMember, error) {
	staff, err := s.repo.GetStaffByPhone(ctx, phone)
	if err != nil || staff == nil || !staff.IsActive {
		return nil, errors.New(CodeStaffNotRegistered)
	}
	return staff, nil
}

func (s *OTPService) SendOTP(ctx context.Context, phone, ip string) error {
	staff, err := s.activeStaff(ctx, phone)
	if err != nil {
		return err
	}
	return s.codes.Send(ctx, staff.Phone, ip)
}

func (s *OTPService) VerifyOTP(ctx context.Context, phone, code string) (*StaffMember, error) {
	staff, err := s.activeStaff(ctx, phone)
	if err != nil {
		return nil, err
	}
	if err := s.codes.Verify(ctx, staff.Phone, code); err != nil {
		return nil, err
	}
	return staff, nil
}
