import { Router, Response } from 'express';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { generateWasteInsights } from '../services/insightsEngine';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: AuthRequest, res: Response) => {
  const thresholdRaw = Number(req.query.latteThreshold);
  const latteThreshold =
    Number.isFinite(thresholdRaw) && thresholdRaw >= 5 && thresholdRaw <= 100
      ? thresholdRaw
      : 20;

  const insights = await generateWasteInsights(req.userId!, latteThreshold);
  res.json(insights);
});

export default router;
