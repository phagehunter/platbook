<script lang="ts">
	import Mark from './Mark.svelte';

	/** A line that says what is loading, led by the turning mark. */
	let { label, class: cls = '' }: { label: string; class?: string } = $props();
</script>

<p class="flex items-center gap-2 text-xs text-ink-muted {cls}" role="status">
	<Mark size={14} busy />
	<span>{label}</span>
</p>
