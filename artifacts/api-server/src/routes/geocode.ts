import { Router, type IRouter } from "express";
import { GeocodeAddressQueryParams } from "@workspace/api-zod";
import { geocodeWithCache } from "../lib/geo";

const router: IRouter = Router();

router.get("/geocode", async (req, res) => {
  const parsed = GeocodeAddressQueryParams.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter at least 3 characters for the address." });
    return;
  }

  try {
    const result = await geocodeWithCache(parsed.data.q);
    if (!result) {
      res.status(404).json({
        error: "Could not find coordinates for that address. Try adding a city or postal code.",
      });
      return;
    }

    res.json(result);
  } catch (err) {
    req.log.error({ err }, "Geocode route error");
    res.status(500).json({ error: "Geocoding service temporarily unavailable." });
  }
});

export default router;
