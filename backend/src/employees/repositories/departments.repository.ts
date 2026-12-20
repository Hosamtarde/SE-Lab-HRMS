import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Department } from '../entities/department.entity';

@Injectable()
export class DepartmentsRepository {
  constructor(
    @InjectRepository(Department)
    private readonly departments: Repository<Department>,
  ) {}

  findAll(): Promise<Department[]> {
    return this.departments.find({ order: { departmentName: 'ASC' } });
  }

  exists(departmentId: number): Promise<boolean> {
    return this.departments.existsBy({ departmentId });
  }
}
