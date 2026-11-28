import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconBriefcase, IconFileText, IconCalendarEvent, IconStar } from '@tabler/icons-react';
import { useDashboardMetricsQuery } from '../api/useDashboard';
import { useMyPendingReviewsQuery } from '../api/useInterviewReviews';
import { useMyInterviewsQuery } from '../api/useInterviews';
import { InterviewStatus } from '../../services/interview.service';

const DASHBOARD_LIST_PAGE_SIZE = 4;

export interface PendingReviewItem {
  id: string;
  scheduledTime: string;
  candidateId: string;
  candidateName: string;
  position: string;
}

export function useDashboardData() {
  const { t } = useTranslation('dashboard');
  const [reviewsPage, setReviewsPage] = useState(1);
  const [interviewsPage, setInterviewsPage] = useState(1);

  const { data: metrics, isLoading: isLoadingMetrics } = useDashboardMetricsQuery();
  const { data: pendingReviewsData, isLoading: isLoadingPendingReviews } = useMyPendingReviewsQuery(1, 50);

  const startDate = useMemo(() => new Date().toISOString(), []);

  const { data: upcomingInterviewsData, isLoading: isLoadingInterviews } = useMyInterviewsQuery({
    limit: 50,
    status: [InterviewStatus.SCHEDULED, InterviewStatus.RESCHEDULED],
    start_date: startDate,
    order: 'ASC',
  });

  const allPendingReviewItems = useMemo<PendingReviewItem[]>(() => {
    return [...(pendingReviewsData?.data || [])]
      .sort((a, b) => new Date(a.scheduled_time).getTime() - new Date(b.scheduled_time).getTime())
      .flatMap((interview) =>
        (interview.applications || [])
          .filter((app) => app.candidate && app.job_offer)
          .map((app) => ({
            id: `${interview.id}-${app.id}`,
            scheduledTime: interview.scheduled_time,
            candidateId: app.candidate.id,
            candidateName: `${app.candidate.user?.first_name} ${app.candidate.user?.last_name}`,
            position: app.job_offer!.position,
          })),
      );
  }, [pendingReviewsData]);

  const reviewsTotalPages = Math.ceil(allPendingReviewItems.length / DASHBOARD_LIST_PAGE_SIZE);
  const safeReviewsPage = Math.min(reviewsPage, Math.max(1, reviewsTotalPages));
  const pendingReviews = useMemo(() => {
    const start = (safeReviewsPage - 1) * DASHBOARD_LIST_PAGE_SIZE;
    return allPendingReviewItems.slice(start, start + DASHBOARD_LIST_PAGE_SIZE);
  }, [allPendingReviewItems, safeReviewsPage]);

  const allUpcomingInterviews = useMemo(() => {
    return [...(upcomingInterviewsData?.data || [])]
      .filter((interview) => interview.applications?.[0]?.candidate && interview.applications?.[0]?.job_offer)
      .sort((a, b) => new Date(a.scheduled_time).getTime() - new Date(b.scheduled_time).getTime());
  }, [upcomingInterviewsData]);

  const interviewsTotalPages = Math.ceil(allUpcomingInterviews.length / DASHBOARD_LIST_PAGE_SIZE);
  const safeInterviewsPage = Math.min(interviewsPage, Math.max(1, interviewsTotalPages));
  const upcomingInterviews = useMemo(() => {
    const start = (safeInterviewsPage - 1) * DASHBOARD_LIST_PAGE_SIZE;
    return allUpcomingInterviews.slice(start, start + DASHBOARD_LIST_PAGE_SIZE);
  }, [allUpcomingInterviews, safeInterviewsPage]);

  const stats = metrics
    ? [
        { label: t('stats.activeJobOffers'), value: metrics.activeJobOffers, icon: IconBriefcase, color: 'blue' },
        { label: t('stats.applicationsToday'), value: metrics.applicationsToday, icon: IconFileText, color: 'teal' },
        { label: t('stats.pendingInterviews'), value: metrics.pendingInterviews, icon: IconCalendarEvent, color: 'violet' },
        { label: t('stats.pendingReviews'), value: metrics.pendingReviews, icon: IconStar, color: 'amber' },
      ]
    : [];

  const maxCandidates = metrics
    ? Math.max(0, ...metrics.candidatesPerJob.map((c) => c.count))
    : 0;

  const isLoading = isLoadingMetrics || !metrics;

  return {
    metrics,
    isLoading,
    isLoadingInterviews,
    isLoadingPendingReviews,
    stats,
    maxCandidates,
    pendingReviews,
    reviewsPage: safeReviewsPage,
    reviewsTotalPages,
    setReviewsPage,
    upcomingInterviews,
    interviewsPage: safeInterviewsPage,
    interviewsTotalPages,
    setInterviewsPage,
  };
}

