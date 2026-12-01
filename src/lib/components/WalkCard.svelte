<script lang="ts">
	import { fade, fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { base } from '$app/paths';
	import Icon from './Icon.svelte';
	import { FOOD_BY_TRACE, type Walk } from '$lib/config/foods';
	import { STAGES, STAGE_BY_ID, type StageId } from '$lib/config/stages';

	/**
	 * One step of a food's path, shown over the map. The row of eight squares is the eight stages:
	 * the stage of this step is filled, stages already passed are tinted, the rest are outlines.
	 */
	let {
		walk,
		step,
		compact = false,
		ongo,
		onend
	}: {
		walk: Walk;
		step: number;
		/** a detail panel is open, so the card keeps to its header and buttons */
		compact?: boolean;
		ongo: (step: number) => void;
		onend: () => void;
	} = $props();

	const s = $derived(walk.steps[step]);
	const stage = $derived(STAGE_BY_ID[s.stage as StageId]);
	const food = $derived(FOOD_BY_TRACE[walk.id]);
	const passed = $derived(new Set(walk.steps.slice(0, step).map((x) => x.stage)));
	const last = $derived(step === walk.steps.length - 1);

	const still =
		typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
	const ms = (n: number) => (still ? 0 : n);
	/** the text block's height, so the card grows and shrinks smoothly between steps */
	let h = $state(0);

	const BTN =
		'rounded-md border border-line px-3 py-1.5 text-sm text-ink hover:bg-surface-2 disabled:opacity-40 disabled:hover:bg-transparent';
</script>

<section
	class="pointer-events-auto rounded-card border border-line bg-surface shadow-panel"
	aria-label="Following {food?.food ?? walk.name}"
	in:fly={{ y: 16, duration: ms(320), easing: cubicOut }}
	out:fade={{ duration: ms(160) }}
>
	<div class="flex items-center gap-3 px-4 pt-3">
		<ol class="flex gap-1" aria-hidden="true">
			{#each STAGES as st (st.id)}
				<li
					class="size-2.5 border transition-colors duration-500"
					style:border-color={st.color}
					style:background={st.id === s.stage
						? st.color
						: passed.has(st.id)
							? `color-mix(in srgb, ${st.color} 35%, transparent)`
							: 'transparent'}
				></li>
			{/each}
		</ol>
		<p class="min-w-0 flex-1 truncate text-xs text-ink-muted">
			{food?.food ?? walk.name}, step {step + 1} of {walk.steps.length}
		</p>
		<button
			type="button"
			class="-mr-1.5 grid size-9 shrink-0 place-items-center rounded text-ink-muted hover:bg-surface-2 hover:text-ink"
			aria-label="End and return to the map"
			onclick={onend}><Icon name="close" /></button
		>
	</div>

	<div
		class="overflow-hidden transition-[height] duration-300 ease-out"
		style:height={h ? `${h}px` : 'auto'}
	>
		<div bind:clientHeight={h} class="px-4 pb-1" aria-live="polite">
			{#key step}
				<div in:fly={{ y: 10, duration: ms(300), delay: ms(60), easing: cubicOut }}>
					<h2 class="text-base leading-snug font-semibold">{s.title}</h2>
					<p class="mt-0.5 text-xs text-ink-muted">{stage.name}</p>
					{#if !compact}
						<p class="mt-2 text-sm leading-relaxed">{s.text}</p>
					{/if}
				</div>
			{/key}
		</div>
	</div>

	<div class="flex items-center gap-2 px-4 pt-2 pb-3">
		<button type="button" class={BTN} disabled={step === 0} onclick={() => ongo(step - 1)}
			>Back</button
		>
		{#if last}
			<button type="button" class="{BTN} border-accent" onclick={onend}>Finish</button>
		{:else}
			<button
				type="button"
				class="rounded-md bg-accent px-4 py-1.5 text-sm font-semibold text-canvas hover:brightness-110"
				onclick={() => ongo(step + 1)}>Next</button
			>
		{/if}
		<a
			class="ml-auto text-xs text-ink-muted underline decoration-line underline-offset-4 hover:text-ink"
			href="{base}/trace/{walk.id}/">Figures and sources</a
		>
	</div>
</section>
