<script lang="ts">
	import { base } from '$app/paths';
	import { FOODS } from '$lib/config/foods';
	import SearchBox from './SearchBox.svelte';
	import type { Hit } from '$lib/search/lookup';

	let {
		onpick,
		onwalk,
		onskip
	}: {
		onpick: (hit: Exclude<Hit, { kind: 'note' }>) => void;
		onwalk: (trace: string) => void;
		onskip: () => void;
	} = $props();
</script>

<div class="absolute inset-0 z-20 grid place-items-center bg-canvas/45 p-4">
	<section
		class="w-full max-w-md rounded-card border border-line bg-surface p-6 shadow-panel sm:p-7"
		aria-labelledby="start-title"
	>
		<h2 id="start-title" class="text-xl leading-snug font-semibold sm:text-2xl">
			See the agricultural system within 50 miles of a place
		</h2>
		<p class="mt-2 text-sm leading-relaxed text-ink-muted">
			Enter a ZIP code or a city. The map draws a 50-mile circle and lists the sites on public
			record inside it.
		</p>
		<div class="mt-5">
			<SearchBox {onpick} large action="Show the area" placeholder="ZIP code or city" />
		</div>
		<p class="mt-3 text-xs leading-relaxed text-ink-faint">
			A plant number from a meat, poultry, or egg package also works. Type EST and the number
			printed inside the USDA mark.
		</p>
		<div class="mt-5 border-t border-line pt-4">
			<h3 class="text-sm font-semibold">Or follow a food through the system</h3>
			<p class="mt-1 text-xs leading-relaxed text-ink-muted">
				The map moves from farms to plants to ports, one step at a time.
			</p>
			<div class="mt-3 grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-2">
				{#each FOODS as f (f.trace)}
					<button
						type="button"
						class="rounded-md border border-line px-1 py-2 text-center hover:border-ink-faint hover:bg-surface-2"
						onclick={() => onwalk(f.trace)}
					>
						<span class="block text-sm font-semibold whitespace-nowrap">{f.food}</span>
						<span class="block text-xs whitespace-nowrap text-ink-muted">{f.from}</span>
					</button>
				{/each}
			</div>
		</div>
		<div class="mt-5 border-t border-line pt-4">
			<button
				type="button"
				class="text-sm text-ink-muted underline decoration-line underline-offset-4 hover:text-ink"
				onclick={onskip}
			>
				Go to the national map
			</button>
			<p class="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-muted">
				<a
					class="underline decoration-line underline-offset-4 hover:text-ink"
					href="{base}/learn/reading-the-map/">How to read the map</a
				>
				<a
					class="underline decoration-line underline-offset-4 hover:text-ink"
					href="{base}/learn/inspection-mark/">Find the plant on a package</a
				>
				<a class="underline decoration-line underline-offset-4 hover:text-ink" href="{base}/about/"
					>About</a
				>
			</p>
		</div>
	</section>
</div>
