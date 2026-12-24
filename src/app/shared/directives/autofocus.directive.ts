import { AfterViewInit, Directive, ElementRef, inject, input } from '@angular/core';

@Directive({ selector: '[appAutofocus]' })
export class AutofocusDirective implements AfterViewInit {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly appAutofocus = input<boolean | ''>(true);

  ngAfterViewInit(): void {
    if (this.appAutofocus() !== false) setTimeout(() => this.el.nativeElement.focus());
  }
}
