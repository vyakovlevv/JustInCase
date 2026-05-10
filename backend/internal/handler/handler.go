package handler

import (
	"encoding/json"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/justincase/backend/internal/service"
)

type Handler struct {
	svc *service.Service
}

func New(svc *service.Service) *Handler {
	return &Handler{svc: svc}
}

func (h *Handler) RegisterRoutes(r *gin.Engine) {
	api := r.Group("/api")
	{
		api.GET("/config",       h.GetConfig)
		api.GET("/contract/abi", h.GetContractABI)
		api.GET("/health",       h.Health)
	}
}

func (h *Handler) GetConfig(c *gin.Context) {
	c.JSON(http.StatusOK, h.svc.GetConfig())
}

func (h *Handler) GetContractABI(c *gin.Context) {
	raw := h.svc.GetContractABI()
	var parsed interface{}
	if err := json.Unmarshal(raw, &parsed); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to parse ABI"})
		return
	}
	c.JSON(http.StatusOK, parsed)
}

func (h *Handler) Health(c *gin.Context) {
	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}
