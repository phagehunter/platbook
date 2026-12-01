<script lang="ts">
	/** A small line chart of one series. Points are [x, value] or [x, value, label for x]. */
	export type Point = [number, number] | [number, number, string];

	let {
		points,
		unit,
		color,
		domain,
		label
	}: {
		points: Point[];
		unit: string;
		color: string;
		/** first and last year on the x axis, shared by the charts in one group */
		domain: [number, number];
		label: string;
	} = $props();

	const W = 320;
	const H = 132;
	// percent charts keep a left margin for the 0, 50, and 100 labels
	const L = $derived(unit === '%' ? 30 : 8);
	const R = 8;
	const T = 22;
	const B = 22;

	const pct = $derived(unit === '%');
	const top = $derived(pct ? 100 : Math.max(...points.map((p) => p[1])) * 1.08);
	const x = (v: number) =>
		L + (domain[1] === domain[0] ? 0.5 : (v - domain[0]) / (domain[1] - domain[0])) * (W - L - R);
	const y = (v: number) => T + (1 - v / top) * (H - T - B);
	const fmt = (v: number) => (pct ? `${v}%` : v.toLocaleString('en-US'));
	const path = $derived(
		points.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('')
	);
	const first = $derived(points[0]);
	const last = $derived(points[points.length - 1]);
	const xl = (p: Point) => p[2] ?? String(p[0]);
	/** keep an end label inside the frame */
	const anchor = (p: Point) => (x(p[0]) < 40 ? 'start' : x(p[0]) > W - 40 ? 'end' : 'middle');
</script>

<svg viewBox="0 0 {W} {H}" class="block w-full" role="img" aria-label={label}>
	{#if pct}
		{#each [0, 50, 100] as g (g)}
			<line x1={L} x2={W - R} y1={y(g)} y2={y(g)} stroke="var(--color-line)" stroke-width="1" />
			<text x={L - 5} y={y(g) + 3} text-anchor="end" font-size="9" fill="var(--color-ink-faint)"
				>{g}{g === 100 ? '%' : ''}</text
			>
		{/each}
	{:else}
		<line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="var(--color-line)" stroke-width="1" />
	{/if}
	<path d={path} fill="none" stroke={color} stroke-width="2" stroke-linejoin="round" />
	{#each points as p (p[0])}
		<circle cx={x(p[0])} cy={y(p[1])} r="2.6" fill={color}>
			<title>{xl(p)}: {fmt(p[1])}</title>
		</circle>
	{/each}
	{#each points.length > 1 ? [first, last] : [first] as p (p[0])}
		<text
			x={x(p[0])}
			y={Math.max(11, y(p[1]) - 8)}
			text-anchor={anchor(p)}
			font-size="11"
			font-weight="600"
			fill="var(--color-ink)">{fmt(p[1])}</text
		>
		<text x={x(p[0])} y={H - 6} text-anchor={anchor(p)} font-size="10" fill="var(--color-ink-muted)"
			>{xl(p)}</text
		>
	{/each}
</svg>
