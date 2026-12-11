import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import { AppError } from '../utils/http.js'

export async function authenticate(req, _res, next) {
  const header = req.get('authorization')
  if (!header?.startsWith('Bearer ')) return next(new AppError(401, 'Sign in to continue.'))

  try {
    const payload = jwt.verify(header.slice(7), process.env.JWT_SECRET, { issuer: 'labpulse' })
    const user = await User.findById(payload.sub).select('name email role active createdAt')
    if (!user?.active) return next(new AppError(401, 'This account is inactive.'))
    req.user = user
    return next()
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      return next(new AppError(401, 'Your session has expired. Sign in again.'))
    }
    return next(error)
  }
}

export function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return next(new AppError(403, 'You do not have permission to perform this action.'))
    return next()
  }
}
