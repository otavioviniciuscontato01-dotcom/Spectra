import { useCallback } from "react";

export function useFormatters() {
  const formatCurrency = useCallback((value: number): string => {
    return value.toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  }, []);

  const formatDate = useCallback((date: string | Date): string => {
    return new Date(date).toLocaleDateString("pt-BR");
  }, []);

  const formatDateTime = useCallback((date: string | Date): string => {
    return new Date(date).toLocaleString("pt-BR");
  }, []);

  const formatPhone = useCallback((phone: string): string => {
    const cleaned = phone.replace(/\D/g, "");
    if (cleaned.length === 11) {
      return cleaned.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
    }
    if (cleaned.length === 10) {
      return cleaned.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
    }
    return phone;
  }, []);

  const formatNumber = useCallback((value: number, decimals = 2): string => {
    return value.toLocaleString("pt-BR", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }, []);

  return {
    formatCurrency,
    formatDate,
    formatDateTime,
    formatPhone,
    formatNumber,
  };
}

// Standalone functions for non-component usage
export const formatCurrency = (value: number): string => {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
};

export const formatDate = (date: string | Date): string => {
  return new Date(date).toLocaleDateString("pt-BR");
};

export const formatDateTime = (date: string | Date): string => {
  return new Date(date).toLocaleString("pt-BR");
};
