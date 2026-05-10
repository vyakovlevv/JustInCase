package service

import (
	_ "embed"

	"github.com/justincase/backend/internal/config"
)

//go:embed abi.json
var contractABI []byte

type ConfigResponse struct {
	ContractAddress string `json:"contractAddress"`
	ChainID         int64  `json:"chainId"`
	RPCURL          string `json:"rpcUrl"`
}

type Service struct {
	cfg *config.Config
}

func New(cfg *config.Config) *Service {
	return &Service{cfg: cfg}
}

func (s *Service) GetConfig() ConfigResponse {
	return ConfigResponse{
		ContractAddress: s.cfg.ContractAddress,
		ChainID:         s.cfg.ChainID,
		RPCURL:          s.cfg.RPCURL,
	}
}

func (s *Service) GetContractABI() []byte {
	return contractABI
}
