import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import geocodeRouter from "./geocode";
import postsRouter from "./posts";
import receivingRouter from "./receiving";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(geocodeRouter);
router.use(postsRouter);
router.use(receivingRouter);

export default router;
