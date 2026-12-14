import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import geocodeRouter from "./geocode";
import postsRouter from "./posts";
import receivingRouter from "./receiving";
import insightsRouter from "./insights";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(geocodeRouter);
router.use(postsRouter);
router.use(receivingRouter);
router.use(insightsRouter);

export default router;
