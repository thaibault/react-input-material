// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
'use strict'
/* !
    region header
    Copyright Torben Sickert (info["~at~"]tsickert.com) 16.12.2012

    License
    -------

    This library written by Torben Sickert stands under a creative commons
    naming 4.0 international license.
    See https://creativecommons.org/licenses/by/4.0/deed.de
    endregion
*/
// region imports
import type {Properties} from '../components/TextInput/type'
import type {
    InputComponentReference
} from '../components/TextInput/lifecycle'

import {describe, expect, test} from '@jest/globals'

import {TIPTAP_DEFAULT_OPTIONS} from '../components/TextInput/helper'
import {
    applyInitialSelectionAriaAttributes,
    determineInputDomNode,
    synchronizeInputAttributes
} from '../components/TextInput/lifecycle'
import {determineEditorProperties} from '../components/TextInput/properties'
// endregion
describe('TextInput/lifecycle', () => {
    test('determineInputDomNode', () => {
        const input = document.createElement('input')

        expect(determineInputDomNode(undefined)).toBeUndefined()
        expect(determineInputDomNode(null)).toBeUndefined()
        for (const reference of [
            {input},
            {input: {input}},
            {input: {input: {input}}}
        ])
            expect(determineInputDomNode(
                reference as unknown as InputComponentReference
            )).toBe(input)
    })
    test('synchronizeInputAttributes', () => {
        const input = document.createElement('input')
        /**
         * Synchronizes given properties into the input.
         * @param properties - Properties to apply.
         * @param useSuggestions - Whether suggestions are used.
         */
        const synchronize = (
            properties: Partial<Properties<string>>, useSuggestions = false
        ): void => {
            synchronizeInputAttributes(
                input, 'id', properties as Properties<string>, useSuggestions
            )
        }

        synchronize({valid: false})
        expect(input.getAttribute('aria-errormessage'))
            .toStrictEqual('id-error-message')
        expect(input.getAttribute('aria-invalid')).toStrictEqual('true')

        synchronize({showDeclaration: true, valid: true})
        expect(input.hasAttribute('aria-errormessage')).toStrictEqual(false)
        expect(input.hasAttribute('aria-invalid')).toStrictEqual(false)
        expect(input.getAttribute('aria-describedby'))
            .toStrictEqual('id-declaration')

        synchronize({searchSelection: true, valid: true}, true)
        expect(input.hasAttribute('aria-describedby')).toStrictEqual(false)
        expect(input.getAttribute('role')).toStrictEqual('searchbox')
        expect(input.getAttribute('aria-autocomplete')).toStrictEqual('inline')

        input.setAttribute('type', 'search')
        input.removeAttribute('role')
        synchronize({valid: true}, true)
        expect(input.hasAttribute('role')).toStrictEqual(false)
        expect(input.getAttribute('aria-autocomplete')).toStrictEqual('list')

        synchronize({valid: true})
        expect(input.hasAttribute('aria-autocomplete')).toStrictEqual(false)

        input.removeAttribute('type')
        synchronize({valid: true}, true)
        expect(input.getAttribute('role')).toStrictEqual('searchbox')
        synchronize({valid: true})
        expect(input.hasAttribute('role')).toStrictEqual(false)

        // NOTE: Configured attributes have precedence.
        synchronize({valid: true}, true)
        synchronize({
            attributes: {ariaInvalid: 'false', role: 'textbox'}, valid: true
        })
        expect(input.getAttribute('role')).toStrictEqual('textbox')
        expect(input.getAttribute('aria-invalid')).toStrictEqual('false')

        input.setAttribute('disabled', '')
        synchronize({
            attributes: {disabled: false, maxLength: 3, required: true},
            valid: true
        })
        expect(input.hasAttribute('disabled')).toStrictEqual(false)
        expect(input.getAttribute('max-length')).toStrictEqual('3')
        expect(input.getAttribute('required')).toStrictEqual('')
    })
    test('applyInitialSelectionAriaAttributes', () => {
        applyInitialSelectionAriaAttributes(null)

        const wrapper = document.createElement('div')
        wrapper.innerHTML =
            '<div aria-haspopup="listbox">' +
            '<i class="mdc-select__dropdown-icon-active"></i>' +
            '<i class="mdc-select__dropdown-icon-inactive" ' +
            'aria-hidden="false"></i>' +
            '</div>'
        applyInitialSelectionAriaAttributes(wrapper)

        const selection = wrapper.firstChild as HTMLElement
        expect(selection.getAttribute('aria-expanded')).toStrictEqual('false')
        expect(selection.children[0].getAttribute('aria-hidden'))
            .toStrictEqual('true')
        // NOTE: Existing attributes are left untouched.
        expect(selection.children[1].getAttribute('aria-hidden'))
            .toStrictEqual('false')

        selection.setAttribute('aria-expanded', 'true')
        applyInitialSelectionAriaAttributes(wrapper)
        expect(selection.getAttribute('aria-expanded')).toStrictEqual('true')
    })
    test('determineEditorProperties', () => {
        /**
         * Determines editor properties for given editor.
         * @param editor - Configured editor.
         * @param isAdvancedEditor - Whether an advanced editor is rendered.
         * @returns Determined editor properties.
         */
        const determine = (editor: string, isAdvancedEditor = true) =>
            determineEditorProperties(
                {editor} as Properties<string>, isAdvancedEditor
            )

        expect(determine('code', false)).toStrictEqual({})
        expect(determine('code(javascript)'))
            .toStrictEqual({editor: {modeName: 'javascript'}})
        expect(determine('code()')).toStrictEqual({})
        expect(determine('richtext'))
            .toStrictEqual({editor: TIPTAP_DEFAULT_OPTIONS})
        expect(determine('richtext(simple)'))
            .toStrictEqual({editor: TIPTAP_DEFAULT_OPTIONS})
        // NOTE: The code editor determines its default language itself.
        expect(determine('code')).toStrictEqual({})
    })
})
