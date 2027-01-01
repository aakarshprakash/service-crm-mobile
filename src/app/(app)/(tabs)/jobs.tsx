import { useEffect, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api, type Envelope, type Paginated } from '@/lib/api';
import type { Job, JobStatus } from '@/lib/types';
import { Empty, ErrorView, Icon, Input, Loading, Segmented } from '@/components/ui';
import { JobCard } from '@/components/JobCard';
import { colors } from '@/components/theme';

type Tab = 'all' | 'todo' | 'waiting' | 'parts' | 'done';

// "All" comes first and is the default: every job that isn't finished. Completed and cancelled ones are under "Done".
// Every status is in one of the others, so no job can go missing.
const TABS: { value: Tab; label: string; statuses: JobStatus[] }[] = [
  { value: 'all', label: 'All', statuses: ['open', 'in_progress', 'pending', 'part_pending', 'cancel_requested'] },
  { value: 'todo', label: 'Open', statuses: ['open', 'in_progress'] },
  { value: 'waiting', label: 'Pending', statuses: ['pending', 'cancel_requested'] },
  { value: 'parts', label: 'Part pending', statuses: ['part_pending'] },
  { value: 'done', label: 'Done', statuses: ['completed', 'cancelled'] },
];

export default function Jobs() {
  const params = useLocalSearchParams<{ status?: Tab }>();
  const [tab, setTab] = useState<Tab>(params.status ?? 'all');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    if (params.status) setTab(params.status);
  }, [params.status]);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  // Under 'tech-jobs', so everything that refreshes the lists refreshes the numbers on the filters too.
  const counts = useQuery({ queryKey: ['tech-jobs', 'counts'], queryFn: () => api.get<Envelope<Record<JobStatus, number>>>('/jobs/counts').then((r) => r.data) });
  // A search looks across every status, finished jobs too (those last).
  const searching = !!debounced;
  const statuses = TABS.find((t) => t.value === tab)!.statuses;
  const q = useInfiniteQuery({
    queryKey: ['tech-jobs', searching ? 'search' : tab, debounced],
    queryFn: ({ pageParam }) => api.get<Paginated<Job>>('/jobs', { status: searching ? undefined : statuses.join(','), search: debounced, sort: searching ? 'work' : tab === 'done' ? undefined : 'scheduled', page: pageParam, per_page: 20 }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.current_page < last.meta.last_page ? last.meta.current_page + 1 : undefined),
  });
  const jobs = q.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: 16, paddingBottom: 6, gap: 10 }}>
        <View>
          <Input value={search} onChangeText={setSearch} placeholder="Search name, phone, job no. or part code" style={{ paddingLeft: 40 }} returnKeyType="search" />
          <View style={{ position: 'absolute', left: 12, top: 13 }}>
            <Icon name="search" size={18} color={colors.faint} />
          </View>
        </View>
        {!debounced && (
          <Segmented
            columns={3}
            value={tab}
            onChange={setTab}
            options={TABS.map((t) => ({
              value: t.value,
              label: t.label,
              count: !counts.data ? undefined : t.statuses.reduce((n, s) => n + (counts.data[s] ?? 0), 0),
            }))}
          />
        )}
      </View>
      {q.isPending ? (
        <Loading />
      ) : !q.data ? (
        <ErrorView error={q.error} onRetry={q.refetch} />
      ) : (
        <FlatList
          // A new list for each filter and search, so it always opens at the first job.
          key={searching ? `search ${debounced}` : tab}
          data={jobs}
          keyExtractor={(j) => String(j.id)}
          contentContainerStyle={{ padding: 16, paddingTop: 4, gap: 10 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); counts.refetch(); }} colors={[colors.brand]} />}
          onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
          onEndReachedThreshold={0.4}
          initialNumToRender={6}
          maxToRenderPerBatch={6}
          windowSize={7}
          removeClippedSubviews
          ListEmptyComponent={<Empty icon="clipboard-outline" title={debounced ? `Nothing matches “${debounced}”` : 'No jobs here'} message={debounced ? undefined : 'New jobs assigned to you show up here.'} />}
          ListFooterComponent={q.isFetchingNextPage ? <Loading /> : null}
          renderItem={({ item: j }) => <JobCard job={j} />}
        />
      )}
    </View>
  );
}
