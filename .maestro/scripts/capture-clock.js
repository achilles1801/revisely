// Capture only (capture/site-media-105): the seed's "now" is CAPTURE_NOW, so its today is the flow's clock day.
const at = Date.parse(process.env.CAPTURE_NOW);
if (Number.isFinite(at)) Date.now = () => at;
