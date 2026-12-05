import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateOrganizationSettingsDto } from './update-organization-settings.dto';

describe('UpdateOrganizationSettingsDto', () => {
  it('should pass validation for valid targetLocales', async () => {
    const dto = plainToInstance(UpdateOrganizationSettingsDto, {
      targetLocales: ['en_US', 'es_ES'],
    });

    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should reject invalid locale strings in targetLocales', async () => {
    const dto = plainToInstance(UpdateOrganizationSettingsDto, {
      targetLocales: ['invalid_locale', 'not-a-locale'],
    });

    const errors = await validate(dto);
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('targetLocales');
  });

  it('should reject targetLocales when any element is invalid', async () => {
    const dto = plainToInstance(UpdateOrganizationSettingsDto, {
      targetLocales: ['en_US', 'invalid_locale'],
    });

    const errors = await validate(dto);
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('targetLocales');
  });

  it('should keep existing defaultLocale validation behavior', async () => {
    const validDto = plainToInstance(UpdateOrganizationSettingsDto, {
      defaultLocale: 'en_US',
    });
    expect(await validate(validDto)).toHaveLength(0);

    const invalidDto = plainToInstance(UpdateOrganizationSettingsDto, {
      defaultLocale: 'invalid_locale',
    });
    const errors = await validate(invalidDto);
    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('defaultLocale');
  });
});
