<script lang="ts">
	/**
	 * Platbook's own small icons. Each is drawn on a 16-unit sheet with ruled, square-ended lines,
	 * the way a plat is drafted, and takes its color from the text around it.
	 */
	type Name = 'search' | 'sheets' | 'close' | 'play' | 'pause';
	let { name, size = 16 }: { name: Name; size?: number } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 16 16"
	fill="none"
	stroke="currentColor"
	stroke-width="1.5"
	stroke-linecap="square"
	stroke-linejoin="miter"
	aria-hidden="true"
	class="shrink-0"
>
	{#if name === 'search'}
		<!-- a square survey loupe -->
		<rect x="2.75" y="2.75" width="7.5" height="7.5" />
		<path d="M11 11l2.75 2.75" />
	{:else if name === 'sheets'}
		<!-- two plat sheets, one over the other -->
		<rect x="2.75" y="5.75" width="7.5" height="7.5" />
		<path d="M5.75 5.25v-2.5h7.5v7.5h-2.5" />
	{:else if name === 'close'}
		<path d="M4 4l8 8M12 4l-8 8" />
	{:else if name === 'play'}
		<path d="M4.5 3v10l8.5-5z" fill="currentColor" stroke="none" />
	{:else if name === 'pause'}
		<path d="M3.5 3h3.5v10H3.5zM9 3h3.5v10H9z" fill="currentColor" stroke="none" />
	{/if}
</svg>
