// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
/** @module TextInput/lifecycle */
'use strict'
/* !
    region header
    [Project page](https://tsickert.com/react-material-input)

    Copyright Torben Sickert (info["~at~"]tsickert.com) 16.12.2012

    License
    -------

    This library written by Torben Sickert stands under a creative commons
    naming 4.0 international license.
    See https://creativecommons.org/licenses/by/4.0/deed.de
    endregion
*/
// region imports
import type {Mapping} from 'clientnode'
import type {GenericEvent} from 'react-generic-tools/type'

import type {
    InputReference, TextAreaReference
} from '../../implementations/type'

import type {Reference as CodeMirrorReference} from './CodeMirror/index'
import type {Reference as TipTapReference} from './Tiptap/index'

import type {EditorReference, Properties} from './type'

import {camelCaseToDelimited} from 'clientnode'
import {useEffect} from 'react'
// endregion
export type InputComponentReference =
    CodeMirrorReference | InputReference | TipTapReference | null
/**
 * Determines the native input dom node of given (possibly nested) input
 * component reference.
 * @param inputReference - Reference of the rendered input component.
 * @returns Determined dom node or "undefined" if not available yet.
 */
export const determineInputDomNode = (
    inputReference: InputComponentReference | undefined
): HTMLElement | undefined => {
    if (!inputReference?.input)
        return undefined

    let input = inputReference.input as
        HTMLElement |
        TextAreaReference |
        EditorReference |
        undefined

    if (Object.prototype.hasOwnProperty.call(input, 'input')) {
        input =
            (input as Partial<TextAreaReference | EditorReference>).input as
                HTMLElement | TextAreaReference | undefined
        if (input && Object.prototype.hasOwnProperty.call(input, 'input'))
            input = (input as Partial<TextAreaReference>).input as HTMLElement
    }

    return input as HTMLElement | undefined
}
/**
 * Applies aria attributes regarding validation, searching and declaration
 * state as well as configured native attributes to given input dom node.
 * @param inputDomNode - Native input to configure.
 * @param id - Component identifier to derive referenced element ids from.
 * @param properties - Consolidated properties.
 * @param useSuggestions - Whether suggestions are used.
 */
export const synchronizeInputAttributes = <Type = unknown>(
    inputDomNode: HTMLElement,
    id: string,
    properties: Properties<Type>,
    useSuggestions: boolean
): void => {
    const determinedAttributes: Mapping<
        boolean | number | string
    > = {}
    const attributesToRemove: Array<string> = []

    // Apply aria attributes regarding validation state.
    if (properties.valid) {
        attributesToRemove.push('ariaErrormessage')
        attributesToRemove.push('ariaInvalid')
    } else {
        determinedAttributes.ariaErrormessage =
            `${id}-error-message`
        determinedAttributes.ariaInvalid = 'true'
    }

    // Apply aria attributes regarding searching.
    if (useSuggestions) {
        if (inputDomNode.getAttribute('type') !== 'search')
            determinedAttributes.role = 'searchbox'

        determinedAttributes.ariaAutocomplete =
            properties.searchSelection ? 'inline' : 'list'
    } else {
        // NOTE: Only remove the search role applied previously.
        if (inputDomNode.getAttribute('role') === 'searchbox')
            attributesToRemove.push('role')
        attributesToRemove.push('ariaAutocomplete')
    }

    if (properties.showDeclaration)
        determinedAttributes.ariaDescribedby = `${id}-declaration`
    else
        attributesToRemove.push('ariaDescribedby')

    const attributes = {
        ...determinedAttributes, ...properties.attributes || {}
    }

    // Apply configured native input properties.
    for (const [name, value] of Object.entries(attributes)) {
        const attributeName: string = camelCaseToDelimited(name)

        if (typeof value === 'boolean')
            if (value)
                inputDomNode.setAttribute(attributeName, '')
            else
                inputDomNode.removeAttribute(attributeName)
        else
            inputDomNode.setAttribute(attributeName, String(value))
    }

    for (const name of attributesToRemove) {
        // NOTE: Explicitly configured attributes have precedence.
        if (Object.prototype.hasOwnProperty.call(attributes, name))
            continue

        const attributeName: string = camelCaseToDelimited(name)
        if (inputDomNode.hasAttribute(attributeName))
            inputDomNode.removeAttribute(attributeName)
    }
}
/**
 * Connects error message, declaration and search state with the native
 * input after each re-rendering of relevant properties.
 * @param inputReference - Reference of the rendered input component.
 * @param id - Component identifier to derive referenced element ids from.
 * @param properties - Consolidated properties.
 * @param useSuggestions - Whether suggestions are used.
 */
export const useInputAttributeSynchronization = <Type = unknown>(
    inputReference: InputComponentReference | undefined,
    id: string,
    properties: Properties<Type>,
    useSuggestions: boolean
): void => {
    useEffect(
        () => {
            const inputDomNode = determineInputDomNode(inputReference)
            if (inputDomNode)
                synchronizeInputAttributes<Type>(
                    inputDomNode, id, properties, useSuggestions
                )
        },
        [
            inputReference?.input,
            useSuggestions,
            properties.searchSelection,
            properties.showDeclaration,
            properties.attributes
        ]
    )
}
/**
 * Sets initial aria list box opening and hidden icon state of a rendered
 * select field.
 * @param wrapperDomNode - Wrapping dom node containing the select field.
 */
export const applyInitialSelectionAriaAttributes = (
    wrapperDomNode: HTMLElement | null | undefined
): void => {
    const selectionWrapper: HTMLElement | null | undefined =
        wrapperDomNode?.querySelector('[aria-haspopup="listbox"]')
    if (selectionWrapper) {
        if (!selectionWrapper.hasAttribute('aria-expanded'))
            selectionWrapper.setAttribute('aria-expanded', 'false')

        const activeIcon: HTMLElement | null = selectionWrapper
            .querySelector('.mdc-select__dropdown-icon-active')
        if (activeIcon && !activeIcon.hasAttribute('aria-hidden'))
            activeIcon.setAttribute('aria-hidden', 'true')

        const inactiveIcon: HTMLElement | null = selectionWrapper
            .querySelector('.mdc-select__dropdown-icon-inactive')
        if (inactiveIcon && !inactiveIcon.hasAttribute('aria-hidden'))
            inactiveIcon.setAttribute('aria-hidden', 'true')
    }
}
/**
 * Sets initial aria list box opening and hidden state after each rendering
 * of a selection.
 * @param isSelection - Whether a select field is rendered.
 * @param wrapperDomNode - Wrapping dom node containing the select field.
 */
export const useInitialSelectionAriaAttributes = (
    isSelection: boolean, wrapperDomNode: HTMLElement | null | undefined
): void => {
    useEffect(() => {
        if (isSelection)
            applyInitialSelectionAriaAttributes(wrapperDomNode)
    })
}
/**
 * Captures key down events on disabled select fields to avoid accidentally
 * opening their menu.
 * @param isSelection - Whether a select field is rendered.
 * @param wrapperDomNode - Wrapping dom node containing the select field.
 * @param properties - Consolidated properties.
 */
export const useDisabledSelectionKeyCapture = <Type = unknown>(
    isSelection: boolean,
    wrapperDomNode: HTMLElement | null | undefined,
    properties: Properties<Type>
): void => {
    useEffect((): undefined | (() => void) => {
        if (isSelection) {
            const selectionWrapper: HTMLElement | null | undefined =
                wrapperDomNode?.querySelector('[aria-haspopup="listbox"]')
            if (selectionWrapper) {
                /**
                 * Stops propagation of key down events while the select field
                 * is disabled.
                 * @param event - Keyboard event to handle.
                 */
                const handler = (event: KeyboardEvent) => {
                    if (properties.disabled)
                        event.stopPropagation()
                }

                selectionWrapper.addEventListener('keydown', handler, true)

                return () => {
                    selectionWrapper.removeEventListener(
                        'keydown', handler, true
                    )
                }
            }
        }
    })
}
/**
 * Triggers an initial change event once if configured to let consumers
 * receive the consolidated properties.
 * @param properties - Consolidated properties of the first rendering.
 * @param onChange - Change handler to trigger.
 */
export const useInitialPropertiesConsolidation = <Type = unknown>(
    properties: Properties<Type>, onChange: (event: GenericEvent) => void
): void => {
    useEffect(
        () => {
            if (properties.triggerInitialPropertiesConsolidation)
                onChange(new Event(
                    'genericInitialPropertiesConsolidation'
                ) as unknown as GenericEvent)
        },
        []
    )
}
