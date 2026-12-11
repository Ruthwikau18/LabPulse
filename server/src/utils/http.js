export class AppError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function sendData(res, data, status = 200) {
  return res.status(status).json({ success: true, data })
}
