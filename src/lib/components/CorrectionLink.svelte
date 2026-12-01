<script lang="ts">
	import { base } from '$app/paths';

	/** A link to the feedback form that carries the name of the record on screen and its address. */
	let { about }: { about: string } = $props();

	const href = (at: string) =>
		`${base}/feedback/?about=${encodeURIComponent(about)}${at ? `&at=${encodeURIComponent(at)}` : ''}`;
	/** The map keeps its address current as the reader moves, so the address is read at the click. */
	function stamp(e: MouseEvent) {
		const a = e.currentTarget as HTMLAnchorElement;
		a.href = href(location.pathname.slice(base.length) + location.search + location.hash);
	}
</script>

<a
	class="underline decoration-line underline-offset-2 hover:text-ink"
	href={href('')}
	onclick={stamp}>Suggest a correction</a
>
