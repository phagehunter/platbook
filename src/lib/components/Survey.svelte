<script lang="ts">
	/**
	 * The page loader: one township of thirty-six sections, lit one after another in the order land
	 * surveys number them. Section 1 is the top right corner; the count runs left along the first
	 * row, drops down, runs right along the second, and so on to section 36 at the bottom right.
	 * The caption says what is loading at that moment.
	 */
	let { label, done = false }: { label: string; done?: boolean } = $props();

	/** position in the survey order for the cell at a row and column */
	const order = (row: number, col: number) => row * 6 + (row % 2 === 0 ? 5 - col : col);
	const cells = Array.from({ length: 36 }, (_, i) => order(Math.floor(i / 6), i % 6));
</script>

<div
	class="survey pointer-events-none absolute inset-0 z-10 grid place-items-center bg-canvas"
	class:done
	aria-hidden={done}
>
	<div class="flex flex-col items-center gap-4">
		<div class="grid grid-cols-6 gap-px bg-line p-px" aria-hidden="true">
			{#each cells as n, i (i)}
				<span class="cell block size-2.5 bg-canvas" style:--n={n}></span>
			{/each}
		</div>
		<p class="text-sm text-ink-muted" role="status">{done ? '' : label}</p>
	</div>
</div>

<style>
	.survey {
		transition:
			opacity 0.5s ease-out,
			visibility 0s 0.5s;
	}
	.survey.done {
		opacity: 0;
		visibility: hidden;
	}
	.cell {
		animation: lit 1.8s calc(var(--n) * 0.03s) infinite both;
	}
	.done .cell {
		animation-play-state: paused;
	}
	@keyframes lit {
		0%,
		42%,
		100% {
			background: var(--color-canvas);
		}
		8% {
			background: var(--color-accent);
		}
		22% {
			background: color-mix(in srgb, var(--color-accent) 35%, var(--color-canvas));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.cell {
			animation: none;
		}
		/* a still sheet with the first section filled */
		.cell[style*='--n: 0;'],
		.cell[style*='--n:0;'] {
			background: var(--color-accent);
		}
	}
</style>
