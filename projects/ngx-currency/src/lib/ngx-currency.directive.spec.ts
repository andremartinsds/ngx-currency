import {
  Component,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import {
  ComponentFixture,
  TestBed,
  fakeAsync,
  tick,
} from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { NgxCurrencyConfig, NgxCurrencyInputMode } from './ngx-currency.config';
import { NgxCurrencyDirective } from './ngx-currency.directive';
import { provideEnvironmentNgxCurrency } from './ngx-currency.providers';

const BRL: Partial<NgxCurrencyConfig> = {
  prefix: 'R$ ',
  thousands: '.',
  decimal: ',',
};

@Component({
  imports: [ReactiveFormsModule, NgxCurrencyDirective],
  template: `
    <input [currencyMask]="options()" [formControl]="control" />
  `,
})
class CurrencyMaskHostComponent {
  options = signal<Partial<NgxCurrencyConfig>>(BRL);
  control = new FormControl<number | null>(null);
}

@Component({
  imports: [ReactiveFormsModule, NgxCurrencyDirective],
  template: `
    <input currencyMask [options]="options" [formControl]="control" />
  `,
})
class DeprecatedOptionsHostComponent {
  options: Partial<NgxCurrencyConfig> = BRL;
  control = new FormControl<number | null>(null);
}

@Component({
  imports: [ReactiveFormsModule, NgxCurrencyDirective],
  template: `
    <input currencyMask readonly [formControl]="control" />
  `,
})
class ReadonlyHostComponent {
  control = new FormControl<number | null>(12.34);
}

function keyboardEvent(
  type: 'keydown' | 'keypress',
  keyCode: number,
  init: KeyboardEventInit = {},
): KeyboardEvent {
  const event = new KeyboardEvent(type, {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  Object.defineProperty(event, 'keyCode', { get: () => keyCode });
  Object.defineProperty(event, 'which', { get: () => keyCode });
  return event;
}

function type(input: HTMLInputElement, text: string): void {
  for (const char of text) {
    input.dispatchEvent(keyboardEvent('keypress', char.charCodeAt(0)));
  }
}

function moveCursorToEnd(input: HTMLInputElement): void {
  input.setSelectionRange(input.value.length, input.value.length);
}

function backspace(input: HTMLInputElement): KeyboardEvent {
  const event = keyboardEvent('keydown', 8);
  input.dispatchEvent(event);
  return event;
}

describe('NgxCurrencyDirective', () => {
  let fixture: ComponentFixture<CurrencyMaskHostComponent>;
  let host: CurrencyMaskHostComponent;
  let input: HTMLInputElement;

  function setup(
    options: Partial<NgxCurrencyConfig>,
    initialValue: number | null = null,
  ): void {
    fixture = TestBed.createComponent(CurrencyMaskHostComponent);
    host = fixture.componentInstance;
    host.options.set(options);
    host.control.setValue(initialValue);
    fixture.detectChanges();
    input = fixture.nativeElement.querySelector('input');
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection()],
    });
  });

  describe('formatting the model value', () => {
    it('formats the initial value with the given options', () => {
      setup(BRL, 1234.5);
      expect(input.value).toBe('R$ 1.234,50');
    });

    it('formats values set later on the control', () => {
      setup(BRL);
      host.control.setValue(98765.43);
      expect(input.value).toBe('R$ 98.765,43');
    });

    it('shows an empty field for null', () => {
      setup(BRL, 10);
      host.control.setValue(null);
      expect(input.value).toBe('');
    });

    it('formats negative values when negatives are allowed', () => {
      setup(BRL, -42.1);
      expect(input.value).toBe('-R$ 42,10');
    });

    it('rounds to the configured precision', () => {
      setup({ ...BRL, precision: 0 }, 1234.56);
      expect(input.value).toBe('R$ 1.235');
    });

    it('supports a precision greater than 2', () => {
      setup({ ...BRL, precision: 3 }, 1.5);
      expect(input.value).toBe('R$ 1,500');
    });

    it('supports a suffix', () => {
      setup({ prefix: '', suffix: ' %', decimal: ',', thousands: '.' }, 12.5);
      expect(input.value).toBe('12,50 %');
    });

    it('clamps the initial value to max', () => {
      setup({ ...BRL, max: 100 }, 250);
      expect(input.value).toBe('R$ 100,00');
    });

    it('reformats when the options change', () => {
      setup(BRL, 1234.5);
      host.options.set({ prefix: '$ ', thousands: ',', decimal: '.' });
      fixture.detectChanges();
      expect(input.value).toBe('$ 1,234.50');
      expect(host.control.value).toBe(1234.5);
    });

    it('aligns the text to the right by default', () => {
      setup(BRL);
      expect(input.style.textAlign).toBe('right');
    });

    it('applies the align option', () => {
      setup({ ...BRL, align: 'left' });
      expect(input.style.textAlign).toBe('left');
    });
  });

  describe('typing in financial mode', () => {
    it('shifts digits from the decimals as the user types', () => {
      setup(BRL);
      type(input, '123456');
      expect(input.value).toBe('R$ 1.234,56');
      expect(host.control.value).toBe(1234.56);
    });

    it('ignores letters', () => {
      setup(BRL);
      type(input, '1a2b');
      expect(input.value).toBe('R$ 0,12');
      expect(host.control.value).toBe(0.12);
    });

    it('removes the last digit with backspace', () => {
      setup(BRL, 1234.56);
      moveCursorToEnd(input);
      const event = backspace(input);
      expect(event.defaultPrevented).toBeTrue();
      expect(input.value).toBe('R$ 123,45');
      expect(host.control.value).toBe(123.45);
    });

    it('turns the value negative with "-" and positive with "+"', () => {
      setup(BRL, 10);
      moveCursorToEnd(input);
      type(input, '-');
      expect(host.control.value).toBe(-10);
      type(input, '+');
      expect(host.control.value).toBe(10);
    });

    it('does not turn the value negative when allowNegative is false', () => {
      setup({ ...BRL, allowNegative: false }, 10);
      moveCursorToEnd(input);
      type(input, '-');
      expect(input.value).toBe('R$ 10,00');
      expect(host.control.value).toBe(10);
    });

    it('shows a negative model value even when allowNegative is false', () => {
      setup({ ...BRL, allowNegative: false }, -5);
      expect(input.value).toBe('-R$ 5,00');
      expect(host.control.value).toBe(-5);
    });

    it('turns a negative model value positive once edited when allowNegative is false', () => {
      setup({ ...BRL, allowNegative: false }, -5);
      moveCursorToEnd(input);
      type(input, '0');
      expect(input.value).toBe('R$ 50,00');
      expect(host.control.value).toBe(50);
    });

    it('does not go over max while typing', () => {
      setup({ ...BRL, max: 50 });
      type(input, '99999');
      expect(input.value).toBe('R$ 50,00');
      expect(host.control.value).toBe(50);
    });

    it('replaces the whole value when everything is selected', () => {
      setup(BRL, 1234.56);
      input.setSelectionRange(0, input.value.length);
      type(input, '7');
      expect(host.control.value).toBe(0.07);
    });

    it('respects maxlength counting only digits', () => {
      setup(BRL);
      input.maxLength = 4;
      type(input, '123456');
      expect(host.control.value).toBe(12.34);
    });
  });

  describe('clearing the field', () => {
    it('sets 0 when everything is deleted and nullable is false', () => {
      setup(BRL, 1234.56);
      input.setSelectionRange(0, input.value.length);
      backspace(input);
      expect(host.control.value).toBe(0);
      expect(input.value).toBe('R$ 0,00');
    });

    it('sets null when everything is deleted and nullable is true', () => {
      setup({ ...BRL, nullable: true }, 1234.56);
      input.setSelectionRange(0, input.value.length);
      backspace(input);
      expect(host.control.value).toBeNull();
      expect(input.value).toBe('');
    });
  });

  describe('typing in natural mode', () => {
    it('types integer digits before the decimal separator', () => {
      setup({ ...BRL, inputMode: NgxCurrencyInputMode.Natural });
      type(input, '12');
      expect(host.control.value).toBe(12);
    });

    it('moves to the decimals after the decimal separator', () => {
      setup({ ...BRL, inputMode: NgxCurrencyInputMode.Natural });
      type(input, '12,5');
      expect(host.control.value).toBe(12.5);
    });
  });

  describe('paste and cut', () => {
    it('reformats pasted text', fakeAsync(() => {
      setup(BRL);
      input.value = 'R$ 1.234,56';
      input.dispatchEvent(new Event('paste'));
      tick(1);
      expect(input.value).toBe('R$ 1.234,56');
      expect(host.control.value).toBe(1234.56);
    }));

    it('updates the model after a cut', fakeAsync(() => {
      setup(BRL, 1234.56);
      input.value = 'R$ 34,56';
      input.dispatchEvent(new Event('cut'));
      tick();
      expect(host.control.value).toBe(34.56);
    }));
  });

  describe('form control integration', () => {
    it('marks the control as touched on blur', () => {
      setup(BRL);
      input.dispatchEvent(new FocusEvent('blur'));
      expect(host.control.touched).toBeTrue();
    });

    it('disables the input with the control', () => {
      setup(BRL);
      host.control.disable();
      expect(input.disabled).toBeTrue();
      host.control.enable();
      expect(input.disabled).toBeFalse();
    });

    it('lets Tab through without preventing the default', () => {
      setup(BRL, 10);
      const event = keyboardEvent('keydown', 9);
      input.dispatchEvent(event);
      expect(event.defaultPrevented).toBeFalse();
      expect(host.control.value).toBe(10);
    });

    it('lets Enter through so the form can be submitted', () => {
      setup(BRL, 10);
      const event = keyboardEvent('keypress', 13);
      input.dispatchEvent(event);
      expect(event.defaultPrevented).toBeFalse();
      expect(host.control.value).toBe(10);
      expect(input.value).toBe('R$ 10,00');
    });

    it('prevents dropping text into the field', () => {
      setup(BRL);
      const event = new DragEvent('drop', { cancelable: true });
      input.dispatchEvent(event);
      expect(event.defaultPrevented).toBeTrue();
    });
  });

  describe('deprecated options input', () => {
    it('applies options given through [options]', () => {
      const deprecatedFixture = TestBed.createComponent(
        DeprecatedOptionsHostComponent,
      );
      deprecatedFixture.componentInstance.control.setValue(1234.5);
      deprecatedFixture.detectChanges();
      const deprecatedInput: HTMLInputElement =
        deprecatedFixture.nativeElement.querySelector('input');
      expect(deprecatedInput.value).toBe('R$ 1.234,50');
    });
  });

  describe('readonly input', () => {
    it('ignores typing', () => {
      const readonlyFixture = TestBed.createComponent(ReadonlyHostComponent);
      readonlyFixture.detectChanges();
      const readonlyInput: HTMLInputElement =
        readonlyFixture.nativeElement.querySelector('input');
      const before = readonlyInput.value;
      type(readonlyInput, '9');
      backspace(readonlyInput);
      expect(readonlyInput.value).toBe(before);
      expect(readonlyFixture.componentInstance.control.value).toBe(12.34);
    });
  });
});

describe('provideEnvironmentNgxCurrency', () => {
  it('uses the global options as defaults for every input', () => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideEnvironmentNgxCurrency(BRL),
      ],
    });
    const fixture = TestBed.createComponent(CurrencyMaskHostComponent);
    fixture.componentInstance.options.set({});
    fixture.componentInstance.control.setValue(1234.5);
    fixture.detectChanges();
    const input: HTMLInputElement =
      fixture.nativeElement.querySelector('input');
    expect(input.value).toBe('R$ 1.234,50');
  });

  it('lets the input options override the global options', () => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideEnvironmentNgxCurrency(BRL),
      ],
    });
    const fixture = TestBed.createComponent(CurrencyMaskHostComponent);
    fixture.componentInstance.options.set({ prefix: '€ ' });
    fixture.componentInstance.control.setValue(1234.5);
    fixture.detectChanges();
    const input: HTMLInputElement =
      fixture.nativeElement.querySelector('input');
    expect(input.value).toBe('€ 1.234,50');
  });
});
