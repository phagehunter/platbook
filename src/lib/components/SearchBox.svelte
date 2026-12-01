<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { search, type Hit } from '$lib/search/lookup';

	type Selectable = Exclude<Hit, { kind: 'note' }>;
	let {
		onpick,
		placeholder = 'ZIP code, place, plant, or port',
		large = false,
		action = ''
	}: {
		onpick: (hit: Selectable) => void;
		placeholder?: string;
		large?: boolean;
		action?: string;
	} = $props();

	const uid = $props.id();
	let q = $state('');
	let hits: Hit[] = $state([]);
	let open = $state(false);
	let active = $state(-1);
	let input: HTMLInputElement;
	let timer: ReturnType<typeof setTimeout>;
	let seq = 0;

	const KIND: Record<Hit['kind'], string> = {
		zip: 'ZIP',
		place: 'Place',
		county: 'County',
		state: 'State',
		est: 'Plant',
		site: 'Site',
		port: 'Port',
		zone: 'Region',
		note: ''
	};

	async function run(text: string) {
		const mine = ++seq;
		const r = await search(text);
		if (mine !== seq) return null;
		hits = r;
		active = r.findIndex((h) => h.kind !== 'note');
		open = r.length > 0;
		return r;
	}

	function oninput() {
		clearTimeout(timer);
		if (q.trim().length < 2) {
			seq++;
			hits = [];
			open = false;
			return;
		}
		const text = q;
		timer = setTimeout(() => run(text), 130);
	}

	function choose(h: Hit) {
		if (h.kind === 'note') return;
		q = h.kind === 'est' ? h.label.split('  ')[0] : h.label;
		open = false;
		input?.blur();
		onpick(h);
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		clearTimeout(timer);
		if (open && active >= 0 && hits[active]) return choose(hits[active]);
		const r = await run(q);
		const first = r?.find((h) => h.kind !== 'note');
		if (first && r!.filter((h) => h.kind !== 'note').length === 1) choose(first);
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			open = false;
			return;
		}
		if (!open || !hits.length) return;
		const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
		if (!step) return;
		e.preventDefault();
		let i = active;
		for (let n = 0; n < hits.length; n++) {
			i = (i + step + hits.length) % hits.length;
			if (hits[i].kind !== 'note') break;
		}
		active = i;
	}
</script>

<form class="relative" role="search" onsubmit={submit}>
	<!-- On a narrow screen the button drops under the box and fills the row, so the placeholder is never cut short. Beside the box it keeps its own width. -->
	<div class="flex flex-wrap gap-2">
		<div class="relative {action ? 'min-w-52 flex-[999_1_0%]' : 'min-w-0 flex-1'}">
			<span class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-faint"
				><Icon name="search" /></span
			>
			<input
				bind:this={input}
				bind:value={q}
				{oninput}
				{onkeydown}
				onfocus={() => (open = hits.length > 0)}
				onblur={() => setTimeout(() => (open = false), 150)}
				type="search"
				inputmode="search"
				autocomplete="off"
				spellcheck="false"
				role="combobox"
				aria-expanded={open}
				aria-controls="{uid}-list"
				aria-autocomplete="list"
				aria-activedescendant={open && active >= 0 ? `${uid}-opt-${active}` : undefined}
				aria-label="Search by ZIP code, place, county, state, plant name or number, customs port, or freight region"
				{placeholder}
				class="w-full rounded-lg border border-line bg-surface-2 pr-3 pl-9 text-ink placeholder:text-ink-faint focus:border-accent focus:ring-1 focus:ring-accent {large
					? 'h-12 text-base'
					: 'h-10 text-sm'}"
			/>
		</div>
		{#if action}
			<button
				type="submit"
				class="flex-[1_0_auto] rounded-lg bg-accent px-4 text-sm font-semibold whitespace-nowrap text-canvas hover:brightness-110 focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface focus-visible:outline-none {large
					? 'h-12'
					: 'h-10'}">{action}</button
			>
		{/if}
	</div>

	{#if open}
		<ul
			id="{uid}-list"
			role="listbox"
			class="absolute top-full right-0 left-0 z-30 mt-1.5 max-h-80 overflow-auto rounded-lg border border-line bg-surface py-1 shadow-panel"
		>
			{#each hits as h, i (i)}
				{#if h.kind === 'note'}
					<li class="px-3 py-2" role="presentation">
						<p class="text-sm text-ink">{h.label}</p>
						<p class="mt-0.5 text-xs leading-relaxed text-ink-muted">{h.sub}</p>
					</li>
				{:else}
					<li
						id="{uid}-opt-{i}"
						role="option"
						aria-selected={i === active}
						class="flex cursor-pointer items-baseline gap-2.5 px-3 py-2 {i === active
							? 'bg-surface-2'
							: ''}"
						onmousedown={(e) => {
							e.preventDefault();
							choose(h);
						}}
						onmouseenter={() => (active = i)}
					>
						<span class="w-12 shrink-0 text-xs font-medium text-ink-faint">{KIND[h.kind]}</span>
						<span class="min-w-0">
							<span class="block truncate text-sm text-ink">{h.label}</span>
							<span class="block truncate text-xs text-ink-muted">{h.sub}</span>
						</span>
					</li>
				{/if}
			{/each}
		</ul>
	{/if}
</form>
