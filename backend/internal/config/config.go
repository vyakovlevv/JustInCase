package config

import (
	"os"
	"strconv"
)

type Config struct {
	Port            string
	ContractAddress string
	ChainID         int64
	RPCURL          string
}

func Load() *Config {
	return &Config{
		Port:            getEnv("PORT", "8080"),
		ContractAddress: getEnv("CONTRACT_ADDRESS", "0x0000000000000000000000000000000000000000"),
		ChainID:         getEnvInt("CHAIN_ID", 11155111),
		RPCURL:          getEnv("RPC_URL", ""),
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func getEnvInt(key string, fallback int64) int64 {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.ParseInt(v, 10, 64); err == nil {
			return n
		}
	}
	return fallback
}
