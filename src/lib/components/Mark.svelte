<script lang="ts">
	/**
	 * The Platbook mark: four survey sections, one filled in. While `busy`, the filled section moves
	 * around the four in turn, which is the site's sign that data is loading.
	 */
	let { size = 18, busy = false }: { size?: number; busy?: boolean } = $props();
	// clockwise from the section the still mark fills
	const SECTIONS = [
		[14, 3],
		[14, 14],
		[3, 14],
		[3, 3]
	];
</script>

<svg width={size} height={size} viewBox="0 0 26 26" aria-hidden="true" class="shrink-0" class:busy>
	<g fill="none" stroke="var(--color-accent)" stroke-width="2">
		{#each SECTIONS as [x, y], i (i)}
			<rect {x} {y} width="9" height="9" />
			<rect
				{x}
				{y}
				width="9"
				height="9"
				class="fill"
				fill="var(--color-accent)"
				stroke="none"
				style:--i={i}
				style:opacity={i === 0 ? 1 : 0}
			/>
		{/each}
	</g>
</svg>

<style>
	.fill {
		transition: opacity 0.3s ease-out;
	}
	.busy .fill {
		animation: section 1.2s calc(var(--i) * 0.3s) infinite both;
	}
	@keyframes section {
		0%,
		55%,
		100% {
			opacity: 0;
		}
		12%,
		30% {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.busy .fill {
			animation: none;
		}
	}
</style>
