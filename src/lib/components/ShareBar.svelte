<script lang="ts">
	import { SITE } from '$lib/config/site';

	/**
	 * Buttons for taking what is on screen into an assignment: its address, a citation, and, where the
	 * view holds a table, the figures as a spreadsheet file. Renders buttons only, so the parent sets
	 * the row they sit in.
	 */
	type Cell = string | number | null;
	let {
		title,
		sources = [],
		link,
		csv
	}: {
		/** what is on screen, worded as it should read in a citation */
		title: string;
		/** publishers of the records on screen */
		sources?: string[];
		/** the address to share; read from the browser at the click when left out */
		link?: string;
		/** rows for a spreadsheet file, built at the click */
		csv?: () => { name: string; rows: Cell[][] };
	} = $props();

	let done = $state<'' | 'link' | 'citation'>('');
	const address = () => link ?? location.href;

	async function put(text: string, what: 'link' | 'citation') {
		try {
			await navigator.clipboard.writeText(text);
			done = what;
			setTimeout(() => (done = ''), 1800);
		} catch {
			prompt(`Copy this ${what}`, text);
		}
	}

	function citation() {
		const day = new Date().toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'long',
			day: 'numeric'
		});
		const from = [...new Set(sources.filter(Boolean))];
		const data = from.length ? ` Data from ${from.join('; ')}.` : '';
		return `${SITE.name}. "${title}."${data} Retrieved ${day}, from ${address()}`;
	}

	function download() {
		if (!csv) return;
		const { name, rows } = csv();
		const cell = (c: Cell) => {
			const s = c === null ? '' : String(c);
			return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
		};
		const text = rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
		const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
		const a = document.createElement('a');
		a.href = url;
		a.download = name;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	const BTN =
		'flex-1 rounded-md border border-line px-2 py-1.5 text-xs whitespace-nowrap text-ink hover:bg-surface-2';
</script>

<button type="button" class={BTN} onclick={() => put(address(), 'link')}>
	{done === 'link' ? 'Link copied' : 'Copy link'}
</button>
<button type="button" class={BTN} onclick={() => put(citation(), 'citation')}>
	{done === 'citation' ? 'Citation copied' : 'Copy citation'}
</button>
{#if csv}
	<button type="button" class={BTN} onclick={download}>Download figures</button>
{/if}
<span class="sr-only" role="status">{done ? `${done} copied` : ''}</span>
