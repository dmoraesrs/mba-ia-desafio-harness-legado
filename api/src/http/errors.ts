import { NextFunction, Request, Response } from 'express'
import multer from 'multer'
import { AppError } from '../domain/errors'

export function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next)
  }
}

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: 'not_found', message: 'Rota não encontrada' })
}

function isJsonParseError(err: unknown) {
  return typeof err === 'object' && err !== null && 'type' in err && err.type === 'entity.parse.failed'
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: err.code, message: err.message })
  }
  if (err instanceof multer.MulterError) {
    return res.status(422).json({ error: 'validation_error', message: err.message })
  }
  if (isJsonParseError(err)) {
    return res.status(400).json({ error: 'bad_request', message: 'JSON inválido' })
  }
  console.log('erro inesperado', err)
  res.status(500).json({ error: 'internal_error', message: 'Erro interno' })
}
