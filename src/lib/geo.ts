/** Small geodesy helpers. Positions are [longitude, latitude] in degrees, as MapLibre uses them. */
export type LngLat = [number, number];

const R_MILES = 3958.8;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export function miles(a: LngLat, b: LngLat): number {
	const dLat = rad(b[1] - a[1]);
	const dLon = rad(b[0] - a[0]);
	const h =
		Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
	return R_MILES * 2 * Math.asin(Math.sqrt(h));
}

/** A closed ring of points at a fixed distance from the center. */
export function circle(center: LngLat, radiusMi: number, steps = 96): LngLat[] {
	const [lon, lat] = [rad(center[0]), rad(center[1])];
	const d = radiusMi / R_MILES;
	const ring: LngLat[] = [];
	for (let i = 0; i <= steps; i++) {
		const brg = (2 * Math.PI * i) / steps;
		const lat2 = Math.asin(
			Math.sin(lat) * Math.cos(d) + Math.cos(lat) * Math.sin(d) * Math.cos(brg)
		);
		const lon2 =
			lon +
			Math.atan2(
				Math.sin(brg) * Math.sin(d) * Math.cos(lat),
				Math.cos(d) - Math.sin(lat) * Math.sin(lat2)
			);
		ring.push([+deg(lon2).toFixed(5), +deg(lat2).toFixed(5)]);
	}
	return ring;
}

export function circleBounds(center: LngLat, radiusMi: number): [LngLat, LngLat] {
	const dLat = deg(radiusMi / R_MILES);
	const dLon = dLat / Math.cos(rad(center[1]));
	return [
		[center[0] - dLon, center[1] - dLat],
		[center[0] + dLon, center[1] + dLat]
	];
}
