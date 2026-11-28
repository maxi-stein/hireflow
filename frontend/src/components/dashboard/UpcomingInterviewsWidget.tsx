import { Box, Title, Group, Button, Stack, Text, Pagination } from '@mantine/core';
import { CardBox } from '../shared/CardBox';
import { IconCalendarEvent } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { DashboardListItem } from './DashboardListItem';
import { JoinMeetingButton } from '../shared/JoinMeetingButton';
import type { Interview } from '../../services/interview.service';

interface UpcomingInterviewsWidgetProps {
  upcomingInterviews: Interview[];
  isDark: boolean;
  onViewCalendar: () => void;
  page?: number;
  totalPages?: number;
  onPageChange?: (page: number) => void;
}

export function UpcomingInterviewsWidget({
  upcomingInterviews,
  isDark,
  onViewCalendar,
  page = 1,
  totalPages = 1,
  onPageChange,
}: UpcomingInterviewsWidgetProps) {
  const { t } = useTranslation('dashboard');

  return (
    <CardBox isDark={isDark} variant="gradient" style={{ padding: '24px' }}>
      <Group justify="space-between" mb="lg">
        <Title order={4} fw={700} style={{ color: isDark ? '#f1f5f9' : '#0f172a' }}>
          {t('upcomingInterviews.title')}
        </Title>
        <Button
          variant="subtle"
          size="xs"
          rightSection={<IconCalendarEvent size={13} />}
          onClick={onViewCalendar}
          style={{ fontWeight: 600 }}
        >
          {t('upcomingInterviews.viewCalendar')}
        </Button>
      </Group>

      {upcomingInterviews.length === 0 ? (
        <Box
          py="xl"
          style={{
            textAlign: 'center',
            borderRadius: 12,
            border: `1px dashed ${isDark ? '#334155' : '#e2e8f0'}`,
          }}
        >
          <Text c="dimmed" size="sm">{t('upcomingInterviews.empty')}</Text>
        </Box>
      ) : (
        <>
          <Stack gap={2}>
            {upcomingInterviews.map((interview) => {
              const candidate = interview.applications?.[0]?.candidate;
              const jobOffer = interview.applications?.[0]?.job_offer;
              if (!candidate || !jobOffer) return null;

              return (
                <DashboardListItem
                  key={interview.id}
                  date={interview.scheduled_time}
                  candidateName={`${candidate.user?.first_name} ${candidate.user?.last_name}`}
                  candidateId={candidate.id}
                  position={jobOffer.position}
                  action={
                    interview.meeting_link ? (
                      <JoinMeetingButton meetingLink={interview.meeting_link} />
                    ) : undefined
                  }
                />
              );
            })}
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

