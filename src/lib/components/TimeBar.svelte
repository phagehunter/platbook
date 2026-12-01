<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { onDestroy } from 'svelte';

	/** One row per layer that changes with the year; dots mark the years that layer has data for. */
	export interface Track {
		label: string;
		color: string;
		years: number[];
		showing: number | null;
	}

	let {
		year = $bindable(),
		tracks,
		notes
	}: { year: number; tracks: Track[]; notes: string[] } = $props();

	const all = $derived(tracks.flatMap((t) => t.years));
	const min = $derived(Math.min(...all));
	const max = $derived(Math.max(...all));
	const pos = (y: number) => (max === min ? 0 : ((y - min) / (max - min)) * 100);

	let playing = $state(false);
	let timer: ReturnType<typeof setInterval> | undefined;
	function toggle() {
		playing = !playing;
		clearInterval(timer);
		if (!playing) return;
		if (year >= max) year = min;
		timer = setInterval(() => {
			if (year >= max) {
				playing = false;
				clearInterval(timer);
			} else year += 1;
		}, 700);
	}
	onDestroy(() => clearInterval(timer));
</script>

<section
	class="rounded-card border border-line bg-surface px-4 pt-3 pb-2.5 shadow-panel"
	aria-label="Year"
>
	<div class="flex items-center gap-3">
		<button
			type="button"
			class="grid size-9 shrink-0 place-items-center rounded-md border border-line text-ink hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
			aria-label={playing ? 'Pause' : `Play ${min} to ${max}`}
			onclick={toggle}
		>
			<Icon name={playing ? 'pause' : 'play'} size={14} />
		</button>

		<div class="w-14 shrink-0 text-2xl leading-none font-semibold tabular-nums">{year}</div>

		<div class="min-w-0 flex-1">
			<input
				type="range"
				{min}
				{max}
				step="1"
				bind:value={year}
				aria-label="Year"
				class="year-range block w-full"
			/>
			<!-- the years each layer has data for, on the slider's own scale -->
			<div class="mt-0.5 space-y-1 px-2" aria-hidden="true">
				{#each tracks as t (t.label)}
					<div class="relative h-1.5">
						{#each t.years as y (y)}
							<span
								class="absolute top-0 size-1.5 -translate-x-1/2"
								style:left="{pos(y)}%"
								style:background={t.color}
								style:opacity={y === t.showing ? 1 : 0.35}
							></span>
						{/each}
					</div>
				{/each}
			</div>
			<div class="mt-1 flex justify-between px-0.5 text-xs text-ink-faint tabular-nums">
				<span>{min}</span><span>{max}</span>
			</div>
		</div>
	</div>
	<ul class="mt-1.5 space-y-0.5 text-xs leading-relaxed text-ink-muted">
		{#each tracks as t, i (t.label)}
			<li class="flex gap-2 {i > 0 ? 'hidden sm:flex' : ''}">
				<span class="mt-1.5 inline-block size-1.5 shrink-0" style:background={t.color}></span>
				<span>{notes[i]}</span>
			</li>
		{/each}
	</ul>
</section>

<style>
	.year-range {
		appearance: none;
		height: 1.25rem;
		background: transparent;
		border: 0;
		padding: 0;
	}
	.year-range:focus {
		outline: none;
		box-shadow: none;
	}
	.year-range::-webkit-slider-runnable-track {
		height: 3px;
		border-radius: 2px;
		background: var(--color-line);
	}
	.year-range::-moz-range-track {
		height: 3px;
		border-radius: 2px;
		background: var(--color-line);
	}
	.year-range::-webkit-slider-thumb {
		appearance: none;
		width: 16px;
		height: 16px;
		margin-top: -6.5px;
		border-radius: 1px;
		background: var(--color-ink);
		border: 2px solid var(--color-canvas);
		cursor: grab;
	}
	.year-range::-moz-range-thumb {
		width: 13px;
		height: 13px;
		border-radius: 1px;
		background: var(--color-ink);
		border: 2px solid var(--color-canvas);
		cursor: grab;
	}
	.year-range:focus-visible::-webkit-slider-thumb {
		box-shadow: 0 0 0 3px var(--color-accent);
	}
	.year-range:focus-visible::-moz-range-thumb {
		box-shadow: 0 0 0 3px var(--color-accent);
	}
</style>
