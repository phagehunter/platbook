<script lang="ts">
	import Loading from './Loading.svelte';
	import type { NearItem, Picked } from '$lib/map/facilities';
	import { STAGES } from '$lib/config/stages';

	let {
		label,
		radius,
		items,
		year,
		onselect,
		onclear
	}: {
		label: string;
		radius: number;
		items: NearItem[] | null;
		year: number;
		onselect: (p: Picked) => void;
		onclear: () => void;
	} = $props();

	let expanded: Record<string, boolean> = $state({});

	const groups = $derived.by(() => {
		if (!items) return [];
		const byLayer = new Map<string, NearItem[]>();
		for (const it of items) byLayer.set(it.layer.id, [...(byLayer.get(it.layer.id) ?? []), it]);
		return STAGES.map((stage) => ({
			stage,
			layers: [...byLayer.values()].filter((list) => list[0].layer.stage === stage.id)
		})).filter((g) => g.layers.length);
	});

	/** For layers with very many sites, count them by category in place of naming each one. */
	const breakdown = (list: NearItem[]) => {
		const field = list[0].layer.breakdown!;
		const counts = new Map<string, number>();
		for (const it of list) {
			const k = String(it.props[field] ?? 'Other');
			counts.set(k, (counts.get(k) ?? 0) + 1);
		}
		return [...counts.entries()].sort((a, b) => b[1] - a[1]);
	};

	const title = (it: NearItem) => String(it.props.company ?? it.props.name ?? it.layer.singular);
	const detail = (it: NearItem) =>
		it.layer.id === 'permits' ? String(it.props.animals ?? '') : place(it);
	const place = (it: NearItem) =>
		[it.props.name !== title(it) ? it.props.name : it.props.city, it.props.state ?? it.props.st]
			.filter(Boolean)
			.join(', ');
</script>

<section aria-live="polite">
	<div class="flex items-start justify-between gap-2">
		<div>
			<p class="text-xs text-ink-muted">Within {radius} miles of</p>
			<h2 class="text-base leading-snug font-semibold">{label}</h2>
		</div>
		<button
			type="button"
			class="shrink-0 rounded-md border border-line px-2 py-1 text-xs text-ink-muted hover:bg-surface-2 hover:text-ink"
			onclick={onclear}
		>
			Clear
		</button>
	</div>

	{#if items === null}
		<Loading class="mt-3" label="Counting sites in the circle" />
	{:else if items.length === 0}
		<p class="mt-3 text-sm leading-relaxed text-ink-muted">
			The circle holds no site from the layers that are switched on below.
		</p>
	{:else}
		<p class="mt-2 text-sm text-ink-muted">
			<span class="font-semibold text-ink tabular-nums">{items.length.toLocaleString('en-US')}</span
			>
			{items.length === 1 ? 'site' : 'sites'} on record in the layers switched on below.
		</p>
		<ul class="mt-3 space-y-3">
			{#each groups as g (g.stage.id)}
				{#each g.layers as list (list[0].layer.id)}
					{@const layer = list[0].layer}
					{@const shown = expanded[layer.id] ? list.slice(0, 50) : list.slice(0, 5)}
					<li>
						<div class="flex items-start gap-2 text-sm">
							<span
								class="mt-[0.35em] inline-block size-2.5 shrink-0"
								style:background={g.stage.color}
							></span>
							<span class="min-w-0 font-medium">{layer.label}</span>
							{#if layer.time}<span class="mt-0.5 shrink-0 text-xs text-ink-faint">{year}</span
								>{:else if layer.vintage && /^\d{4}$/.test(layer.vintage)}<span
									class="mt-0.5 shrink-0 text-xs text-ink-faint">{layer.vintage}</span
								>{/if}
							<span class="ml-auto shrink-0 tabular-nums"
								>{list.length.toLocaleString('en-US')}</span
							>
						</div>
						{#if layer.breakdown}
							<ul class="mt-1 ml-4.5 space-y-1">
								{#each breakdown(list) as [name, count] (name)}
									<li class="flex items-baseline gap-2 text-sm">
										<span class="min-w-0 flex-1 truncate text-ink-muted">{name}</span>
										<span class="shrink-0 tabular-nums">{count.toLocaleString('en-US')}</span>
									</li>
								{/each}
							</ul>
							<p class="mt-1.5 ml-4.5 text-xs leading-relaxed text-ink-faint">
								Select a point on the map for a single record.
							</p>
						{:else}
							<ul class="mt-1 ml-4.5 divide-y divide-line/60">
								{#each shown as it (it.props.id)}
									<li>
										<button
											type="button"
											class="flex w-full items-baseline gap-2 py-1.5 text-left hover:text-accent"
											onclick={() => onselect(it)}
										>
											<span class="min-w-0 flex-1">
												<span class="block truncate text-sm">{title(it)}</span>
												<span class="block truncate text-xs text-ink-faint">{detail(it)}</span>
											</span>
											<span class="shrink-0 text-xs text-ink-muted tabular-nums"
												>{it.dist < 10 ? it.dist.toFixed(1) : Math.round(it.dist)} mi</span
											>
										</button>
									</li>
								{/each}
							</ul>
							{#if list.length > 5}
								<button
									type="button"
									class="mt-1 ml-4.5 text-xs text-ink-muted underline decoration-line underline-offset-4 hover:text-ink"
									onclick={() => (expanded[layer.id] = !expanded[layer.id])}
								>
									{expanded[layer.id]
										? 'Show the nearest 5'
										: list.length > 50
											? 'Show the nearest 50'
											: `Show all ${list.length}`}
								</button>
							{/if}
						{/if}
					</li>
				{/each}
			{/each}
		</ul>
	{/if}
</section>
