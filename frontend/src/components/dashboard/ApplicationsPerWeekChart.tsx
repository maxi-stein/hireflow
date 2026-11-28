import { Title, Text, Group, Button } from '@mantine/core';
import { LineChart } from '@mantine/charts';
import '@mantine/charts/styles.css';
import { IconExternalLink } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { CardBox } from '../shared/CardBox';

interface ApplicationsPerWeekChartProps {
  data: Array<{ date: string; count: number }>;
  isDark: boolean;
  onViewApplications?: () => void;
}

export function ApplicationsPerWeekChart({
  data,
  isDark,
  onViewApplications,
}: ApplicationsPerWeekChartProps) {
  const { t } = useTranslation('dashboard');

  return (
    <CardBox isDark={isDark} variant="gradient" style={{ padding: '24px' }}>
      <Group justify="space-between" mb="lg">
        <Title order={4} fw={700} style={{ color: isDark ? '#f1f5f9' : '#0f172a' }}>
          {t('applicationsPerWeek.title')}
        </Title>
        {onViewApplications && (
          <Button
            variant="subtle"
            size="xs"
            rightSection={<IconExternalLink size={13} />}
            onClick={onViewApplications}
            style={{ fontWeight: 600 }}
          >
            {t('applicationsPerWeek.viewApplications')}
          </Button>
        )}
      </Group>
      {data && data.length > 0 ? (
        <LineChart
          h={220}
          data={data}
          dataKey="date"
          withDots
          curveType="monotone"
          gridAxis="y"
          withXAxis
          withYAxis
          series={[{ name: 'count', color: 'blue.5', label: t('applicationsPerWeek.label') }]}
          styles={{
            root: { fontFamily: 'inherit' },
          }}
        />
      ) : (
        <Text c="dimmed" ta="center" py="xl">
          {t('applicationsPerWeek.empty')}
        </Text>
      )}
    </CardBox>
  );
}

