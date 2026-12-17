import { useEffect, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api, type Envelope, type Paginated } from '@/lib/api';
import type { Job, JobStatus } from '@/lib/types';
import { Empty, ErrorView, Icon, Input, Loading, Segmented } from '@/components/ui';
import { JobCard } from '@/components/JobCard';
import { colors } from '@/components/theme';

type Tab = JobStatus | 'all';

// "All" comes first and is the default: a technician who never touches the filter still sees every job of theirs.
const STATUSES: { value: Tab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'Active' },
  { value: 'pending', label: 'Pending' },
  { value: 'part_pending', label: 'Part pending' },
  { value: 'cancel_requested', label: 'Cancel' },
  { value: 'completed', label: 'Done' },
];

export default function Jobs() {
  const params = useLocalSearchParams<{ status?: Tab }>();
  const [status, setStatus] = useState<Tab>(params.status ?? 'all');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    if (params.status) setStatus(params.status);
  }, [params.status]);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  // Under 'tech-jobs', so everything that refreshes the lists refreshes the numbers on the filters too.
  const counts = useQuery({ queryKey: ['tech-jobs', 'counts'], queryFn: () => api.get<Envelope<Record<JobStatus, number>>>('/jobs/counts').then((r) => r.data) });
  // A search looks across every status. "All" lists the jobs still to do first, then completed and cancelled ones.
  const all = !!debounced || status === 'all';
  const q = useInfiniteQuery({
    queryKey: ['tech-jobs', all ? 'all' : status, debounced],
    queryFn: ({ pageParam }) => api.get<Paginated<Job>>('/jobs', { status: all ? undefined : status, search: debounced, sort: all ? 'work' : 'scheduled', page: pageParam, per_page: 20 }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.current_page < last.meta.last_page ? last.meta.current_page + 1 : undefined),
  });
  const jobs = q.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: 16, paddingBottom: 6, gap: 10 }}>
        <View>
          <Input value={search} onChangeText={setSearch} placeholder="Search call ID, customer, phone, serial" style={{ paddingLeft: 40 }} returnKeyType="search" />
          <View style={{ position: 'absolute', left: 12, top: 13 }}>
            <Icon name="search" size={18} color={colors.faint} />
          </View>
        </View>
        {!debounced && (
          <Segmented
            columns={4}
            value={status}
            onChange={setStatus}
            options={STATUSES.map((s) => ({
              ...s,
              count: !counts.data ? undefined : s.value === 'all' ? Object.values(counts.data).reduce((a, b) => a + b, 0) : counts.data[s.value],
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
