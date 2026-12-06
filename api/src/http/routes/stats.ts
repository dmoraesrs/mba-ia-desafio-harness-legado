import { Router } from 'express'
import { AppServices } from '../../services/app-services'
import { requireAuth, requireRole } from '../middlewares/auth'

export default function statsRoutes({ stats }: AppServices) {
  const router = Router()

  router.get('/', requireAuth, requireRole('admin'), async (_req, res, next) => {
    try {
      res.json(await stats.get())
    } catch (err) {
      next(err)
    }
  })

  return router
}
