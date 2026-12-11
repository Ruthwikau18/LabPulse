import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import multer from 'multer'
import { AppError } from '../utils/http.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const uploadsDir = path.resolve(__dirname, '../../uploads')

const allowedImageMimeTypes = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
])

function ensureUploadsDir() {
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true })
  }
}

const imageStorage = multer.diskStorage({
  destination(_req, _file, callback) {
    ensureUploadsDir()
    callback(null, uploadsDir)
  },
  filename(_req, file, callback) {
    const ext = allowedImageMimeTypes.get(file.mimetype) || '.bin'
    callback(null, `${crypto.randomUUID()}${ext}`)
  },
})

const imageUploader = multer({
  storage: imageStorage,
  limits: { fileSize: 3 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, callback) {
    if (!allowedImageMimeTypes.has(file.mimetype)) {
      return callback(new AppError(400, 'Upload a JPG, PNG, or WebP image (max 3 MB).'))
    }
    return callback(null, true)
  },
})

const csvUploader = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 512 * 1024, files: 1 },
  fileFilter(_req, file, callback) {
    const allowed = ['text/csv', 'application/csv', 'application/vnd.ms-excel', 'text/plain']
    const extOk = file.originalname.toLowerCase().endsWith('.csv')
    if (!allowed.includes(file.mimetype) && !extOk) {
      return callback(new AppError(400, 'Upload a valid .csv file (max 512 KB).'))
    }
    return callback(null, true)
  },
})

function wrapMulter(middleware, sizeMessage) {
  return (req, res, next) => {
    middleware(req, res, (error) => {
      if (!error) return next()
      if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') return next(new AppError(400, sizeMessage))
        return next(new AppError(400, error.message))
      }
      return next(error)
    })
  }
}

export const handleIssueImageUpload = wrapMulter(
  imageUploader.single('image'),
  'Uploaded fault image must be 3 MB or smaller.',
)

export const handleCsvUpload = wrapMulter(
  csvUploader.single('file'),
  'Uploaded CSV file must be 512 KB or smaller.',
)

export function removeUploadedFile(filename) {
  if (!filename) return
  const safeName = path.basename(filename)
  const target = path.join(uploadsDir, safeName)
  if (fs.existsSync(target)) {
    fs.unlinkSync(target)
  }
}
