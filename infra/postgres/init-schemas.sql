-- Executed on first PostgreSQL container initialization
CREATE DATABASE n8n_db;

\connect ssa_erp;

CREATE SCHEMA IF NOT EXISTS hr;
CREATE SCHEMA IF NOT EXISTS epc;
CREATE SCHEMA IF NOT EXISTS audit;
