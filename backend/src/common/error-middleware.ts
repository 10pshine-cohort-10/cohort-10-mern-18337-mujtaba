import type { NextFunction, Request, Response } from 'express'
import { ZodError } from 'zod'
import { AppError, InternalError, PayloadTooLargeError, ValidationError } from './errors.js'
import type { ErrorDetail } from './errors.js'

interface ErrorBody {
  error: {
    code: string
    message: string
    requestId: string
    details?: ErrorDetail[]
  }
}

export function notFoundHandler(req: Request, res: Response): void {
  const body: ErrorBody = {
    error: {
      code: 'NOT_FOUND',
      message: `route ${req.method} ${req.path} does not exist`,
      requestId: String(req.id),
    },
  }
  res.status(404).json(body)
}

// express gives every thrown or rejected error to this middleware exactly once
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const appError = toAppError(err)
  const requestId = String(req.id)

  const body: ErrorBody = {
    error: {
      code: appError.code,
      message: appError.message,
      requestId,
    },
  }
  if (appError.details) {
    body.error.details = appError.details
  }

  if (appError.statusCode >= 500) {
    req.log.error({ err: appError, requestId }, 'request failed with a server error')
  } else {
    req.log.warn({ code: appError.code, message: appError.message, requestId }, 'request failed')
  }

  res.status(appError.statusCode).json(body)
}

function toAppError(err: unknown): AppError {
  if (err instanceof AppError) {
    return err
  }
  if (err instanceof ZodError) {
    const details: ErrorDetail[] = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }))
    return new ValidationError('validation failed', details)
  }
  if (err instanceof SyntaxError) {
    // express json parsing reports malformed bodies as SyntaxError
    return new ValidationError('request body is not valid json')
  }
  if (isHttpErrorWithStatus(err, 413)) {
    return new PayloadTooLargeError()
  }
  return new InternalError()
}

function isHttpErrorWithStatus(err: unknown, status: number): boolean {
  if (typeof err !== 'object' || err === null || !('statusCode' in err)) {
    return false
  }
  return (err as { statusCode: unknown }).statusCode === status
}
