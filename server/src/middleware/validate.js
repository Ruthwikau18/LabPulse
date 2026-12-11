import { validationResult } from 'express-validator'
import { AppError } from '../utils/http.js'

export function validate(req, _res, next) {
  const result = validationResult(req)
  if (!result.isEmpty()) return next(new AppError(400, result.array({ onlyFirstError: true }).map((error) => error.msg).join(' ')))
  return next()
}
