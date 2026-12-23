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

interface MappedError {
  appError: AppError
  original: unknown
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
  const { appError, original } = toAppError(err)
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
    // the sanitized error carries no debugging clues, so log the original failure
    req.log.error({ err: original, requestId }, 'request failed with a server error')
  } else {
    req.log.warn({ code: appError.code, message: appError.message, requestId }, 'request failed')
  }

  res.status(appError.statusCode).json(body)
}

function toAppError(err: unknown): MappedError {
  if (err instanceof AppError) {
    return { appError: err, original: err }
  }
  if (err instanceof ZodError) {
    const details: ErrorDetail[] = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }))
    return { appError: new ValidationError('validation failed', details), original: err }
  }
  if (err instanceof SyntaxError) {
    // express json parsing reports malformed bodies as SyntaxError
    return { appError: new ValidationError('request body is not valid json'), original: err }
  }
  const status = httpStatusOf(err)
  if (status === 413) {
    return { appError: new PayloadTooLargeError(), original: err }
  }
  if (status === 415) {
    return {
      appError: new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'the request content type is not supported'),
      original: err,
    }
  }
  if (status !== undefined && status >= 400 && status < 500) {
    return { appError: new AppError(status, 'BAD_REQUEST', 'the request could not be processed'), original: err }
  }
  return { appError: new InternalError(), original: err }
}

function httpStatusOf(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null || !('statusCode' in err)) {
    return undefined
  }
  const status = (err as { statusCode: unknown }).statusCode
  return typeof status === 'number' ? status : undefined
}
