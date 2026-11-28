import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  PaginationDto,
  PaginatedResponse,
} from '../../shared/dto/pagination/pagination.dto';
import { CandidateApplicationService } from '../candidate-application/candidate-application.service';
import { CreateInterviewDto } from './dto/create-interview.dto';
import { UpdateInterviewDto } from './dto/update-interview.dto';
import { Interview } from './entities/interview.entity';
import { InterviewReview } from '../interview-review/entity/interview-review.entity';
import { InterviewStatus } from './interfaces/interview-status.enum';
import { EmployeesService } from '../users/employee/employee.service';
import { FilterInterviewsDto } from './dto/filter-interviews.dto';
import { InterviewType } from './interfaces/interview-type.enum';
import { ApplicationStatus } from '../candidate-application/interfaces/application-status';
import { MailerService } from '../mailer/mailer.service';
import { EmailTemplateType } from '../mailer/utils/email-template.factory';

@Injectable()
export class InterviewService {
  constructor(
    @InjectRepository(Interview)
    private readonly interviewRepository: Repository<Interview>,
    @Inject(EmployeesService)
    private readonly employeeService: EmployeesService,
    @Inject(CandidateApplicationService)
    private readonly candidateApplicationService: CandidateApplicationService,
    @Inject(MailerService)
    private readonly mailerService: MailerService,
  ) {}

  private calculateAverageScore(
    reviews?: InterviewReview[],
    applicationId?: string,
  ): number | null {
    if (!reviews || reviews.length === 0) return null;

    const relevantReviews = applicationId
      ? reviews.filter((r) => r.candidate_application_id === applicationId)
      : reviews;

    const scoredReviews = relevantReviews.filter(
      (r) =>
        r.score !== null &&
        r.score !== undefined &&
        !isNaN(Number(r.score)),
    );

    if (scoredReviews.length === 0) return null;

    const total = scoredReviews.reduce((sum, r) => sum + Number(r.score), 0);
    const avg = total / scoredReviews.length;

    return Math.round(avg * 10) / 10;
  }

  private enrichInterviewWithScores(interview: Interview): Interview {
    if (interview.applications && interview.applications.length > 0) {
      for (const app of interview.applications) {
        app.average_score = this.calculateAverageScore(
          interview.reviews,
          app.id,
        );
      }
    }

    return interview;
  }

  async create(createDto: CreateInterviewDto): Promise<Interview> {
    //If type === individual, then validate if the application_ids array's length is 1
    if (
      createDto.type === InterviewType.INDIVIDUAL &&
      createDto.application_ids.length > 1
    ) {
      throw new BadRequestException(
        'Cannot create an individual interview with more than one candidate_application_id',
      );
    }

    if (new Date(createDto.scheduled_time) < new Date()) {
      throw new BadRequestException('Cannot schedule an interview in the past');
    }
    // Verify all applications for this interviw exists
    const applications = await Promise.all(
      createDto.application_ids.map((id) =>
        this.candidateApplicationService.findOne(id),
      ),
    );

    const notFoundApplications = createDto.application_ids.filter(
      (id, index) => !applications[index],
    );

    if (notFoundApplications.length > 0) {
      throw new NotFoundException(
        `Candidate applications with IDs ${notFoundApplications.join(', ')} not found`,
      );
    }

    // Verify interviewers exists
    const interviewers = await Promise.all(
      createDto.interviewer_ids.map((id) => this.employeeService.findOne(id)),
    );

    const notFoundInterviewers = createDto.interviewer_ids.filter(
      (id, index) => !interviewers[index],
    );

    if (notFoundInterviewers.length > 0) {
      throw new NotFoundException(
        `Interviewers with IDs ${notFoundInterviewers.join(', ')} not found`,
      );
    }
    // Update application status to IN_PROGRESS if currently APPLIED
    for (const app of applications) {
      const existingInterviewsCount = await this.interviewRepository
        .createQueryBuilder('interview')
        .innerJoin('interview.applications', 'application')
        .where('application.id = :appId', { appId: app.id })
        .getCount();

      // If this is not the first interview created, update application timestamp
      if (existingInterviewsCount > 0) {
        await this.candidateApplicationService.updateTimestamp(app.id);
      }

      if (app.status === 'APPLIED') {
        await this.candidateApplicationService.update(app.id, {
          status: ApplicationStatus.IN_PROGRESS,
        });
      }
    }

    // Creating the interview
    const interview = this.interviewRepository.create({
      title: createDto.title,
      type: createDto.type,
      scheduled_time: createDto.scheduled_time,
      meeting_link: createDto.meeting_link,
      status: createDto.status || InterviewStatus.SCHEDULED,
      applications,
      interviewers,
    });

    const savedInterview = await this.interviewRepository.save(interview);

    for (const app of applications) {
      await this.mailerService.sendMail(
        EmailTemplateType.INTERVIEW_CREATED,
        {
          candidateName: app.candidate.user.first_name,
          jobPosition: app.job_offer.position,
          scheduledTime: savedInterview.scheduled_time,
          meetingLink: savedInterview.meeting_link,
          type: savedInterview.type,
        },
        [
          {
            address: app.candidate.user.email,
            name: `${app.candidate.user.first_name} ${app.candidate.user.last_name}`,
          },
        ],
        'Entrevista Programada',
      );
    }

    return this.enrichInterviewWithScores(savedInterview);
  }

  async findAll(
    filterInterviewDto: FilterInterviewsDto,
  ): Promise<PaginatedResponse<Interview>> {
    const {
      page,
      limit,
      applicationId,
      employeeId,
      candidate_application_id,
      start_date,
      end_date,
      status,
      order,
    } = filterInterviewDto;
    const skip = (page - 1) * limit;

    const queryBuilder = this.interviewRepository
      .createQueryBuilder('interview')
      .leftJoinAndSelect('interview.applications', 'application')
      .leftJoinAndSelect('application.job_offer', 'job_offer')
      .leftJoinAndSelect('interview.interviewers', 'interviewer')
      .leftJoinAndSelect('interviewer.user', 'interviewer_user')
      .leftJoinAndSelect('application.candidate', 'candidate')
      .leftJoinAndSelect('candidate.user', 'user')
      .leftJoinAndSelect('interview.reviews', 'review')
      .leftJoinAndSelect('review.employee', 'review_employee')
      .leftJoinAndSelect('review_employee.user', 'review_user');

    if (status && status.length > 0) {
      queryBuilder.andWhere('interview.status IN (:...status)', { status });
    } else {
      queryBuilder.andWhere('interview.status != :cancelledStatus', {
        cancelledStatus: InterviewStatus.CANCELLED,
      });
    }

    const applicationFilter = applicationId || candidate_application_id;
    if (applicationFilter) {
      queryBuilder.andWhere('application.id = :applicationId', {
        applicationId: applicationFilter,
      });
    }

    if (employeeId) {
      queryBuilder.innerJoin(
        'interview.interviewers',
        'filter_interviewer',
        'filter_interviewer.id = :employeeId',
        { employeeId },
      );
    }

    if (start_date && end_date) {
      queryBuilder.andWhere(
        'interview.scheduled_time BETWEEN :start_date AND :end_date',
        {
          start_date,
          end_date,
        },
      );
    } else if (start_date) {
      queryBuilder.andWhere('interview.scheduled_time >= :start_date', {
        start_date,
      });
    } else if (end_date) {
      queryBuilder.andWhere('interview.scheduled_time <= :end_date', {
        end_date,
      });
    }

    const [data, total] = await queryBuilder
      .skip(skip)
      .take(limit)
      .orderBy('interview.scheduled_time', order || 'ASC')
      .getManyAndCount();

    data.forEach((interview) => this.enrichInterviewWithScores(interview));

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string): Promise<Interview> {
    const interview = await this.interviewRepository.findOne({
      where: { id },
      relations: [
        'applications',
        'applications.candidate',
        'applications.candidate.user',
        'applications.job_offer',
        'interviewers',
        'interviewers.user',
        'reviews',
        'reviews.employee',
        'reviews.employee.user',
      ],
    });

    if (!interview) {
      throw new NotFoundException(`Interview with ID ${id} not found`);
    }

    return this.enrichInterviewWithScores(interview);
  }

  async update(id: string, updateDto: UpdateInterviewDto): Promise<Interview> {
    const interview = await this.findOne(id);

    if (interview.status === InterviewStatus.COMPLETED) {
      throw new BadRequestException('Cannot update a completed interview');
    }

    if (
      updateDto.scheduled_time &&
      new Date(updateDto.scheduled_time) < new Date()
    ) {
      throw new BadRequestException('Cannot schedule an interview in the past');
    }

    if (updateDto.application_ids) {
      const applications = await Promise.all(
        updateDto.application_ids.map((id) =>
          this.candidateApplicationService.findOne(id),
        ),
      );

      const notFoundApplications = updateDto.application_ids.filter(
        (id, index) => !applications[index],
      );

      if (notFoundApplications.length > 0) {
        throw new NotFoundException(
          `Candidate applications with IDs ${notFoundApplications.join(', ')} not found`,
        );
      }

      interview.applications = applications;
    }

    if (updateDto.interviewer_ids) {
      const interviewers = await Promise.all(
        updateDto.interviewer_ids.map((id) => this.employeeService.findOne(id)),
      );

      const notFoundInterviewers = updateDto.interviewer_ids.filter(
        (id, index) => !interviewers[index],
      );

      if (notFoundInterviewers.length > 0) {
        throw new NotFoundException(
          `Interviewers with IDs ${notFoundInterviewers.join(', ')} not found`,
        );
      }

      interview.interviewers = interviewers;
    }

    const oldScheduledTime = interview.scheduled_time;

    if (updateDto.title) interview.title = updateDto.title;
    if (updateDto.type) interview.type = updateDto.type;
    if (updateDto.scheduled_time) {
      interview.scheduled_time = updateDto.scheduled_time;
      updateDto.status = InterviewStatus.RESCHEDULED;
    }
    if (updateDto.meeting_link) interview.meeting_link = updateDto.meeting_link;
    if (updateDto.status) interview.status = updateDto.status;

    const savedInterview = await this.interviewRepository.save(interview);

    if (
      updateDto.scheduled_time &&
      new Date(oldScheduledTime).getTime() !==
        new Date(updateDto.scheduled_time).getTime()
    ) {
      for (const app of interview.applications) {
        await this.mailerService.sendMail(
          EmailTemplateType.INTERVIEW_DATE_UPDATED,
          {
            candidateName: app.candidate.user.first_name,
            jobPosition: app.job_offer.position,
            newScheduledTime: savedInterview.scheduled_time,
            meetingLink: savedInterview.meeting_link,
            type: savedInterview.type,
          },
          [
            {
              address: app.candidate.user.email,
              name: `${app.candidate.user.first_name} ${app.candidate.user.last_name}`,
            },
          ],
          'Entrevista Reprogramada',
        );
      }
    }

    return this.enrichInterviewWithScores(savedInterview);
  }

  async remove(id: string): Promise<void> {
    const interview = await this.findOne(id);
    await this.interviewRepository.remove(interview);
  }

  async findByApplication(
    applicationId: string,
    paginationDto: PaginationDto,
  ): Promise<PaginatedResponse<Interview>> {
    return this.findAll({
      ...paginationDto,
      candidate_application_id: applicationId,
    });
  }

  async findByInterviewer(
    employeeId: string,
    paginationDto: PaginationDto,
  ): Promise<PaginatedResponse<Interview>> {
    const { page, limit } = paginationDto;
    const skip = (page - 1) * limit;

    const [data, total] = await this.interviewRepository
      .createQueryBuilder('interview')
      .innerJoinAndSelect('interview.interviewers', 'interviewer')
      .innerJoinAndSelect('interview.applications', 'application')
      .leftJoinAndSelect('interview.reviews', 'review')
      .leftJoinAndSelect('review.employee', 'review_employee')
      .leftJoinAndSelect('review_employee.user', 'review_user')
      .where('interviewer.id = :employeeId', { employeeId })
      .andWhere('interview.status != :cancelledStatus', {
        cancelledStatus: InterviewStatus.CANCELLED,
      })
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    data.forEach((interview) => this.enrichInterviewWithScores(interview));

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findByCandidate(
    candidateId: string,
    paginationDto: PaginationDto = { page: 1, limit: 10 },
  ): Promise<PaginatedResponse<Interview>> {
    const { page, limit } = paginationDto;
    const skip = (page - 1) * limit;

    const [data, total] = await this.interviewRepository
      .createQueryBuilder('interview')
      .innerJoinAndSelect('interview.applications', 'application')
      .innerJoinAndSelect('application.candidate', 'candidate')
      .innerJoinAndSelect('application.job_offer', 'job_offer')
      .innerJoinAndSelect('interview.interviewers', 'interviewer')
      .innerJoinAndSelect('interviewer.user', 'user')
      .leftJoinAndSelect('interview.reviews', 'review')
      .leftJoinAndSelect('review.employee', 'review_employee')
      .leftJoinAndSelect('review_employee.user', 'review_user')
      .where('candidate.id = :candidateId', { candidateId })
      .andWhere('interview.status != :cancelledStatus', {
        cancelledStatus: InterviewStatus.CANCELLED,
      })
      .orderBy('interview.scheduled_time', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    data.forEach((interview) => this.enrichInterviewWithScores(interview));

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
