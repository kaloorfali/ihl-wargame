/**
 * Simple Logger Utility
 *
 * Provides structured logging with levels and categories.
 * In production, only WARN and ERROR messages are logged.
 */

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
export type LogCategory = 'PRESENTER' | 'SYNC' | 'AUTH' | 'DATA' | 'AI' | 'UI' | 'GENERAL';

// Check if we're in production mode
const isProduction = typeof process !== 'undefined' && process.env.NODE_ENV === 'production';

class Logger {
    private static instance: Logger;
    // In production, default to WARN level to suppress DEBUG/INFO
    private currentLevel: LogLevel = isProduction ? 'WARN' : 'INFO';

    private constructor() {}

    static getInstance(): Logger {
        if (!Logger.instance) {
            Logger.instance = new Logger();
        }
        return Logger.instance;
    }

    setLevel(level: LogLevel): void {
        this.currentLevel = level;
    }

    private shouldLog(level: LogLevel): boolean {
        const priority: Record<LogLevel, number> = {
            DEBUG: 0,
            INFO: 1,
            WARN: 2,
            ERROR: 3,
        };
        return priority[level] >= priority[this.currentLevel];
    }

    debug(category: LogCategory, message: string, data?: unknown): void {
        if (!this.shouldLog('DEBUG')) return;
        if (data !== undefined) {
            console.debug(`[DEBUG][${category}]`, message, data);
        } else {
            console.debug(`[DEBUG][${category}]`, message);
        }
    }

    info(category: LogCategory, message: string, data?: unknown): void {
        if (!this.shouldLog('INFO')) return;
        if (data !== undefined) {
            console.info(`[INFO][${category}]`, message, data);
        } else {
            console.info(`[INFO][${category}]`, message);
        }
    }

    warn(category: LogCategory, message: string, data?: unknown): void {
        if (!this.shouldLog('WARN')) return;
        if (data !== undefined) {
            console.warn(`[WARN][${category}]`, message, data);
        } else {
            console.warn(`[WARN][${category}]`, message);
        }
    }

    error(category: LogCategory, message: string, data?: unknown): void {
        if (!this.shouldLog('ERROR')) return;
        if (data !== undefined) {
            console.error(`[ERROR][${category}]`, message, data);
        } else {
            console.error(`[ERROR][${category}]`, message);
        }
    }
}

export const logger = Logger.getInstance();
export default logger;
