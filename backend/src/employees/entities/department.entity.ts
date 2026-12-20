import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('departments')
export class Department {
  @PrimaryGeneratedColumn({ name: 'department_id', type: 'int' })
  departmentId: number;

  @Column({
    name: 'department_name',
    type: 'varchar',
    length: 100,
    unique: true,
  })
  departmentName: string;
}
