<script lang="ts">
	/**
	 * The key beside a label: one filled survey section in the color of its stage. It repeats the
	 * filled square of the Platbook mark. With a number it marks a step in a sequence.
	 */
	let {
		color,
		size = 10,
		n,
		dim = false,
		class: cls = ''
	}: { color: string; size?: number; n?: number; dim?: boolean; class?: string } = $props();
</script>

{#if n === undefined}
	<span
		class="inline-block shrink-0 {cls}"
		style:width="{size / 16}rem"
		style:height="{size / 16}rem"
		style:background={color}
		style:opacity={dim ? 0.45 : 1}
		aria-hidden="true"
	></span>
{:else}
	<span
		class="inline-grid size-6 shrink-0 place-items-center text-xs font-semibold text-canvas tabular-nums {cls}"
		style:background={color}
		aria-hidden="true">{n}</span
	>
{/if}
