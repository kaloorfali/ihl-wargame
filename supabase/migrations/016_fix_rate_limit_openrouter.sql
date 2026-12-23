-- Migration: Fix rate_limit_counter provider constraint for OpenRouter
-- Date: 2026-01-18
-- Fixes: Internal server error when using IHL Advisor
-- Issue: Migration 009 switched to OpenRouter but didn't update rate_limit_counter constraint
--        The CHECK constraint only allowed ('GEMINI', 'OPENAI', 'ANTHROPIC')

-- =============================================================================
-- FIX RATE_LIMIT_COUNTER PROVIDER CONSTRAINT
-- =============================================================================
-- ISSUE: The rate_limit_counter table from 003_atomic_security.sql has:
--        CHECK (provider IN ('GEMINI', 'OPENAI', 'ANTHROPIC'))
--        But app/api/ai/route.ts now passes 'OPENROUTER' as the provider.
-- FIX: Update the constraint to include OPENROUTER.

-- Drop the old constraint
ALTER TABLE public.rate_limit_counter
DROP CONSTRAINT IF EXISTS rate_limit_counter_provider_check;

-- Add updated constraint that includes OPENROUTER
ALTER TABLE public.rate_limit_counter
ADD CONSTRAINT rate_limit_counter_provider_check
CHECK (provider IN ('GEMINI', 'OPENAI', 'ANTHROPIC', 'OPENROUTER'));

-- =============================================================================
-- CLEANUP OLD RECORDS (optional)
-- =============================================================================
-- Rate limit records are minute-based, so old ones are no longer relevant.

DELETE FROM public.rate_limit_counter
WHERE created_at < NOW() - INTERVAL '1 hour';

-- =============================================================================
-- DOCUMENTATION
-- =============================================================================

COMMENT ON TABLE public.rate_limit_counter IS
    'Atomic rate limiting counters per user/provider. Supports OPENROUTER (added 2026-01-18).';
