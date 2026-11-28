import { Box, Title, Group, Button, Stack, Text, Pagination } from '@mantine/core';
import { CardBox } from '../shared/CardBox';
import { IconExternalLink } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { DashboardListItem } from './DashboardListItem';
import type { PendingReviewItem } from '../../hooks/dashboard/useDashboardData';

interface PendingReviewsWidgetProps {
  pendingReviews: PendingReviewItem[];
  isDark: boolean;
  onViewAll: () => void;
  page?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
}

export function PendingReviewsWidget({
  pendingReviews,
  isDark,
  onViewAll,
  page = 1,
  totalPages = 1,
  onPageChange,
}: PendingReviewsWidgetProps) {
  const { t } = useTranslation('dashboard');

  return (
    <CardBox isDark={isDark} variant="gradient" style={{ padding: '24px' }}>
      <Group justify="space-between" mb="lg">
        <Title order={4} fw={700} style={{ color: isDark ? '#f1f5f9' : '#0f172a' }}>
          {t('pendingReviews.title')}
        </Title>
        <Button
          variant="subtle"
          size="xs"
          rightSection={<IconExternalLink size={13} />}
          onClick={onViewAll}
          style={{ fontWeight: 600 }}
        >
          {t('pendingReviews.viewAll')}
        </Button>
      </Group>

      {pendingReviews.length === 0 ? (
        <Box
          py="xl"
          style={{
            textAlign: 'center',
            borderRadius: 12,
            border: `1px dashed ${isDark ? '#334155' : '#e2e8f0'}`,
          }}
        >
          <Text c="dimmed" size="sm">{t('pendingReviews.empty')}</Text>
        </Box>
      ) : (
        <>
          <Stack gap={2}>
            {pendingReviews.map((item) => (
              <DashboardListItem
                key={item.id}
                date={item.scheduledTime}
                candidateName={item.candidateName}
                candidateId={item.candidateId}
                color="orange"
                position={item.position}
              />
            ))}
          </Stack>

          {totalPages > 1 && onPageChange && (
            <Group
              justify="center"
              mt="md"
              pt="sm"
              style={{ borderTop: `1px solid ${isDark ? '#334155' : '#f1f5f9'}` }}
            >
              <Pagination
                total={totalPages}
                value={page}
                onChange={onPageChange}
                size="sm"
              />
            </Group>
          )}
        </>
      )}
    </CardBox>
  );
}

